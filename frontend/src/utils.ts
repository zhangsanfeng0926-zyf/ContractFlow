import type {
  EndpointSummary,
  EnvironmentResponse,
  TestCaseResponse,
  TestHistoryResponse,
  TesterState,
  TestRequestPayload,
} from './types'

export function getErrorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback
}

export function buildParams(
  endpoint: EndpointSummary,
  location: string,
  fallback: string,
) {
  return endpoint.parameters
    .filter((item) => item.location === location)
    .reduce<Record<string, string>>((result, item) => {
      result[item.name] =
        location === 'path' && item.schema_type === 'integer' ? '1' : fallback
      return result
    }, {})
}

export function buildExampleFromSchema(schema: Record<string, unknown>): unknown {
  if ('example' in schema) return schema.example
  if ('default' in schema) return schema.default
  if (Array.isArray(schema.enum) && schema.enum.length) return schema.enum[0]
  if (schema.type === 'string') return 'string'
  if (schema.type === 'integer') return 1
  if (schema.type === 'number') return 1
  if (schema.type === 'boolean') return true
  if (schema.type === 'array') {
    return [buildExampleFromSchema((schema.items as Record<string, unknown>) || {})]
  }

  const properties = (schema.properties as Record<string, Record<string, unknown>>) || {}
  return Object.fromEntries(
    Object.entries(properties).map(([key, value]) => [key, buildExampleFromSchema(value)]),
  )
}

export function buildTesterFromEndpoint(
  endpoint: EndpointSummary,
  environmentState: EnvironmentResponse,
): TesterState {
  const pathParams = buildParams(endpoint, 'path', 'sample')
  const queryParams = buildParams(endpoint, 'query', 'value')
  const headers = buildParams(endpoint, 'header', '')
  const sampleBody = endpoint.request_body?.schema
    ? JSON.stringify(buildExampleFromSchema(endpoint.request_body.schema), null, 2)
    : ''

  return {
    caseName: endpoint.summary,
    baseUrl: environmentState.variables.base_url ? '{{base_url}}' : '',
    method: endpoint.method,
    path: endpoint.path,
    pathParamsText: JSON.stringify(pathParams, null, 2),
    queryParamsText: JSON.stringify(queryParams, null, 2),
    headersText: JSON.stringify(headers, null, 2),
    bodyText: sampleBody,
  }
}

export function parseObjectText(text: string, label: string) {
  const trimmed = text.trim()
  if (!trimmed) return {}

  const parsed = JSON.parse(trimmed)
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`${label} 必须是 JSON 对象。`)
  }

  return Object.fromEntries(
    Object.entries(parsed).map(([key, value]) => [String(key), String(value)]),
  )
}

export function parseBodyText(text: string): unknown {
  const trimmed = text.trim()
  if (!trimmed) return null

  try {
    return JSON.parse(trimmed)
  } catch {
    return trimmed
  }
}

export function buildTesterPayload(
  tester: TesterState,
  endpointId: string,
  environmentId: string,
): TestRequestPayload {
  if (!tester.baseUrl.trim() || !tester.method.trim() || !tester.path.trim()) {
    throw new Error('基础地址、请求方法和请求路径不能为空。')
  }

  return {
    endpoint_id: endpointId || null,
    environment_id: environmentId || null,
    base_url: tester.baseUrl.trim(),
    method: tester.method.trim(),
    path: tester.path.trim(),
    path_params: parseObjectText(tester.pathParamsText, '路径参数'),
    query_params: parseObjectText(tester.queryParamsText, '查询参数'),
    headers: parseObjectText(tester.headersText, '请求头'),
    body: parseBodyText(tester.bodyText),
  }
}

export function testerStateFromCase(
  testCase: Pick<
    TestCaseResponse,
    'name' | 'base_url' | 'method' | 'path' | 'path_params' | 'query_params' | 'headers' | 'body'
  >,
): TesterState {
  return {
    caseName: testCase.name,
    baseUrl: testCase.base_url,
    method: testCase.method,
    path: testCase.path,
    pathParamsText: JSON.stringify(testCase.path_params, null, 2),
    queryParamsText: JSON.stringify(testCase.query_params, null, 2),
    headersText: JSON.stringify(testCase.headers, null, 2),
    bodyText:
      testCase.body === null || testCase.body === undefined
        ? ''
        : typeof testCase.body === 'string'
          ? testCase.body
          : JSON.stringify(testCase.body, null, 2),
  }
}

export function testerStateFromHistory(item: TestHistoryResponse): TesterState {
  return {
    caseName: `${item.method} ${item.path}`,
    baseUrl: item.base_url,
    method: item.method,
    path: item.path,
    pathParamsText: JSON.stringify(item.path_params, null, 2),
    queryParamsText: JSON.stringify(item.query_params, null, 2),
    headersText: JSON.stringify(item.headers, null, 2),
    bodyText:
      item.body === null || item.body === undefined
        ? ''
        : typeof item.body === 'string'
          ? item.body
          : JSON.stringify(item.body, null, 2),
  }
}
