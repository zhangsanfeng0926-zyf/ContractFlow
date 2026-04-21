import type {
  CurlExportResponse,
  EndpointSummary,
  EnvironmentResponse,
  OverviewResponse,
  PostmanEnvironmentExportResponse,
  PostmanExportResponse,
  ProjectEndpointListResponse,
  ProjectSummary,
  SpecDiffResponse,
  SpecSummary,
  TestCaseResponse,
  TestHistoryResponse,
  TestRequestPayload,
  TestResponsePayload,
} from './types'

async function fetchJson<T>(input: string, init?: RequestInit): Promise<T> {
  const response = await fetch(input, init)
  const contentType = response.headers.get('content-type') || ''
  const data = contentType.includes('application/json')
    ? await response.json()
    : null

  if (!response.ok) {
    const detail =
      data && typeof data === 'object' && 'detail' in data
        ? String(data.detail)
        : 'Request failed'
    throw new Error(detail)
  }

  return data as T
}

export const api = {
  getOverview() {
    return fetchJson<OverviewResponse>('/api/overview')
  },
  getProjects() {
    return fetchJson<ProjectSummary[]>('/api/projects')
  },
  createProject(payload: { name: string; description: string | null }) {
    return fetchJson<ProjectSummary>('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
  },
  importSpec(projectId: string, file: File) {
    const formData = new FormData()
    formData.append('file', file)
    return fetchJson<ProjectEndpointListResponse & { title: string; spec_id: string }>(
      `/api/projects/${projectId}/specs/import`,
      { method: 'POST', body: formData },
    )
  },
  getSpecs(projectId: string) {
    return fetchJson<SpecSummary[]>(`/api/projects/${projectId}/specs`)
  },
  getEndpoints(projectId: string, specId = '') {
    const query = specId ? `?spec_id=${encodeURIComponent(specId)}` : ''
    return fetchJson<ProjectEndpointListResponse>(
      `/api/projects/${projectId}/endpoints${query}`,
    )
  },
  getEndpointDetail(projectId: string, endpointId: string, specId = '') {
    const query = specId ? `?spec_id=${encodeURIComponent(specId)}` : ''
    return fetchJson<EndpointSummary>(
      `/api/projects/${projectId}/endpoints/${endpointId}${query}`,
    )
  },
  getEnvironments(projectId: string) {
    return fetchJson<EnvironmentResponse[]>(`/api/projects/${projectId}/environments`)
  },
  createEnvironment(
    projectId: string,
    payload: { name: string; variables: Record<string, string> },
  ) {
    return fetchJson<EnvironmentResponse>(`/api/projects/${projectId}/environments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
  },
  updateEnvironment(
    projectId: string,
    environmentId: string,
    payload: { name: string; variables: Record<string, string> },
  ) {
    return fetchJson<EnvironmentResponse>(
      `/api/projects/${projectId}/environments/${environmentId}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
    )
  },
  saveEnvironment(
    projectId: string,
    payload: { name: string; variables: Record<string, string> },
  ) {
    return fetchJson<EnvironmentResponse>(`/api/projects/${projectId}/environment`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
  },
  runTestRequest(projectId: string, payload: TestRequestPayload) {
    return fetchJson<TestResponsePayload>(`/api/projects/${projectId}/test-request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
  },
  getTestCases(projectId: string) {
    return fetchJson<TestCaseResponse[]>(`/api/projects/${projectId}/test-cases`)
  },
  saveTestCase(
    projectId: string,
    payload: {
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
    },
  ) {
    return fetchJson<TestCaseResponse>(`/api/projects/${projectId}/test-cases`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
  },
  getTestHistory(projectId: string) {
    return fetchJson<TestHistoryResponse[]>(`/api/projects/${projectId}/test-history`)
  },
  getSpecDiff(projectId: string, fromSpecId: string, toSpecId: string) {
    const query = new URLSearchParams({
      from_spec_id: fromSpecId,
      to_spec_id: toSpecId,
    })
    return fetchJson<SpecDiffResponse>(
      `/api/projects/${projectId}/spec-diff?${query.toString()}`,
    )
  },
  getCurlExport(projectId: string, payload: TestRequestPayload) {
    return fetchJson<CurlExportResponse>(`/api/projects/${projectId}/export/curl`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
  },
  getPostmanExport(projectId: string, specId = '') {
    const query = specId ? `?spec_id=${encodeURIComponent(specId)}` : ''
    return fetchJson<PostmanExportResponse>(
      `/api/projects/${projectId}/export/postman${query}`,
    )
  },
  getPostmanEnvironmentExport(projectId: string, environmentId = '') {
    const query = environmentId
      ? `?environment_id=${encodeURIComponent(environmentId)}`
      : ''
    return fetchJson<PostmanEnvironmentExportResponse>(
      `/api/projects/${projectId}/export/postman-environment${query}`,
    )
  },
}
