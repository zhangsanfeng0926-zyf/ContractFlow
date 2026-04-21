export type HighlightItem = {
  title: string
  description: string
}

export type OverviewResponse = {
  name: string
  slogan: string
  goal: string
  mvp_scope: HighlightItem[]
  backend_modules: HighlightItem[]
  architecture_flow: HighlightItem[]
}

export type ProjectSummary = {
  id: string
  name: string
  description: string | null
  created_at: string
  latest_spec_title: string | null
  latest_spec_version: string | null
  latest_endpoint_count: number | null
}

export type ParameterSummary = {
  name: string
  location: string
  required: boolean
  schema_type?: string | null
  description?: string | null
}

export type RequestBodySummary = {
  content_type?: string | null
  required: boolean
  schema?: Record<string, unknown> | null
}

export type ResponseSummary = {
  status_code: string
  description?: string | null
  content_type?: string | null
  schema?: Record<string, unknown> | null
}

export type EndpointSummary = {
  id: string
  path: string
  method: string
  summary: string
  tag: string
  parameters: ParameterSummary[]
  request_body?: RequestBodySummary | null
  responses: ResponseSummary[]
}

export type ProjectEndpointListResponse = {
  project_id: string
  spec_id?: string | null
  title?: string | null
  spec_version?: string | null
  endpoint_count: number
  endpoints: EndpointSummary[]
}

export type EnvironmentResponse = {
  id: string
  project_id: string
  name: string
  variables: Record<string, string>
  updated_at?: string | null
}

export type TestRequestPayload = {
  endpoint_id?: string | null
  environment_id?: string | null
  base_url: string
  method: string
  path: string
  path_params: Record<string, string>
  query_params: Record<string, string>
  headers: Record<string, string>
  body: unknown
}

export type TestResponsePayload = {
  final_url: string
  request_method: string
  request_headers: Record<string, string>
  request_body: unknown
  status_code: number
  response_headers: Record<string, string>
  response_body: unknown
}

export type TestCaseResponse = {
  id: string
  project_id: string
  name: string
  endpoint_id?: string | null
  environment_id?: string | null
  base_url: string
  method: string
  path: string
  path_params: Record<string, string>
  query_params: Record<string, string>
  headers: Record<string, string>
  body: unknown
  created_at: string
  updated_at: string
}

export type TestHistoryResponse = {
  id: string
  project_id: string
  endpoint_id?: string | null
  environment_id?: string | null
  method: string
  base_url: string
  path: string
  path_params: Record<string, string>
  query_params: Record<string, string>
  headers: Record<string, string>
  body: unknown
  request_headers_snapshot: Record<string, string>
  request_body_snapshot: unknown
  final_url: string
  status_code: number
  response_headers: Record<string, string>
  response_body: unknown
  created_at: string
}

export type SpecSummary = {
  id: string
  title: string
  spec_version: string
  spec_format: string
  filename: string
  endpoint_count: number
  uploaded_at: string
}

export type SpecDiffItem = {
  endpoint_id: string
  method: string
  path: string
  summary: string
  change_type: string
  details: string
}

export type SpecDiffResponse = {
  project_id: string
  from_spec_id: string
  to_spec_id: string
  added: SpecDiffItem[]
  removed: SpecDiffItem[]
  changed: SpecDiffItem[]
}

export type CurlExportResponse = {
  command: string
}

export type PostmanExportResponse = {
  collection: Record<string, unknown>
}

export type PostmanEnvironmentExportResponse = {
  environment: Record<string, unknown>
}

export type TesterState = {
  caseName: string
  baseUrl: string
  method: string
  path: string
  pathParamsText: string
  queryParamsText: string
  headersText: string
  bodyText: string
}
