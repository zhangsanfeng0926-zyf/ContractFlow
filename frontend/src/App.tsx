import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import './App.css'
import { api } from './api'
import {
  DetailCode,
  DetailHero,
  DetailRows,
  EmptyState,
  EndpointListPanel,
  HighlightPanel,
  ProjectListPanel,
  SelectableListPanel,
  SpecItems,
} from './components'
import type {
  EndpointSummary,
  EnvironmentResponse,
  OverviewResponse,
  ProjectSummary,
  SpecDiffResponse,
  SpecSummary,
  TestCaseResponse,
  TestHistoryResponse,
  TesterState,
  TestResponsePayload,
} from './types'
import {
  buildTesterFromEndpoint,
  buildTesterPayload,
  getErrorMessage,
  testerStateFromCase,
  testerStateFromHistory,
} from './utils'

const emptyEnvironment: EnvironmentResponse = {
  id: '',
  project_id: '',
  name: 'default',
  variables: {},
  updated_at: null,
}

const emptyTesterState: TesterState = {
  caseName: '',
  baseUrl: '',
  method: '',
  path: '',
  pathParamsText: '{}',
  queryParamsText: '{}',
  headersText: '{}',
  bodyText: '',
}

const locationLabels: Record<string, string> = {
  path: '路径参数',
  query: '查询参数',
  header: '请求头',
  cookie: 'Cookie',
}

function formatLocationLabel(location: string) {
  return locationLabels[location] || location
}

function formatRequiredLabel(required: boolean) {
  return required ? '必填' : '可选'
}

function formatBooleanLabel(value: boolean) {
  return value ? '是' : '否'
}

function App() {
  const [overview, setOverview] = useState<OverviewResponse | null>(null)
  const [projects, setProjects] = useState<ProjectSummary[]>([])
  const [currentProjectId, setCurrentProjectId] = useState('')
  const [specs, setSpecs] = useState<SpecSummary[]>([])
  const [currentSpecId, setCurrentSpecId] = useState('')
  const [fromSpecId, setFromSpecId] = useState('')
  const [toSpecId, setToSpecId] = useState('')
  const [endpoints, setEndpoints] = useState<EndpointSummary[]>([])
  const [currentEndpointId, setCurrentEndpointId] = useState('')
  const [currentEndpoint, setCurrentEndpoint] = useState<EndpointSummary | null>(null)
  const [environments, setEnvironments] = useState<EnvironmentResponse[]>([])
  const [currentEnvironmentId, setCurrentEnvironmentId] = useState('')
  const [isEnvironmentDraft, setIsEnvironmentDraft] = useState(false)
  const [environmentName, setEnvironmentName] = useState('default')
  const [environmentVariablesText, setEnvironmentVariablesText] = useState('{}')
  const [testCases, setTestCases] = useState<TestCaseResponse[]>([])
  const [testHistory, setTestHistory] = useState<TestHistoryResponse[]>([])
  const [tester, setTester] = useState<TesterState>(emptyTesterState)
  const [responsePayload, setResponsePayload] = useState<TestResponsePayload | null>(null)
  const [diffPayload, setDiffPayload] = useState<SpecDiffResponse | null>(null)
  const [exportTitle, setExportTitle] = useState('未导出')
  const [exportText, setExportText] = useState(
    '可以基于当前请求或当前规范生成 Curl、Postman Collection 和环境导出。',
  )
  const [feedback, setFeedback] = useState(
    '先创建项目，再导入 OpenAPI 或 Swagger 文件。',
  )
  const [feedbackError, setFeedbackError] = useState(false)
  const [projectName, setProjectName] = useState('')
  const [projectDescription, setProjectDescription] = useState('')
  const [importFile, setImportFile] = useState<File | null>(null)
  const [loading, setLoading] = useState(true)
  const currentEnvironment =
    environments.find((item) => item.id === currentEnvironmentId) || emptyEnvironment

  useEffect(() => {
    void bootstrap()
  }, [])

  useEffect(() => {
    if (!currentProjectId) {
      setSpecs([])
      setCurrentSpecId('')
      setFromSpecId('')
      setToSpecId('')
      setEndpoints([])
      setCurrentEndpoint(null)
      setEnvironments([])
      setCurrentEnvironmentId('')
      setIsEnvironmentDraft(false)
      setEnvironmentName('default')
      setEnvironmentVariablesText('{}')
      setTestCases([])
      setTestHistory([])
      setResponsePayload(null)
      setDiffPayload(null)
      setExportTitle('未导出')
      setExportText(
        '可以基于当前请求或当前规范生成 Curl、Postman Collection 和环境导出。',
      )
      return
    }

    void loadProjectContext(currentProjectId)
  }, [currentProjectId])

  useEffect(() => {
    if (!currentProjectId) return
    void loadEndpointsForSpec(currentProjectId, currentSpecId)
  }, [currentProjectId, currentSpecId])

  useEffect(() => {
    if (!currentProjectId || !currentEndpointId) {
      setCurrentEndpoint(null)
      return
    }
    void loadSelectedEndpoint(currentProjectId, currentEndpointId, currentSpecId)
  }, [currentProjectId, currentEndpointId, currentSpecId])

  useEffect(() => {
    if (!environments.length) {
      setCurrentEnvironmentId('')
      setIsEnvironmentDraft(false)
      setEnvironmentName('default')
      setEnvironmentVariablesText('{}')
      return
    }

    if (isEnvironmentDraft && !currentEnvironmentId) {
      return
    }

    const selectedEnvironment =
      environments.find((item) => item.id === currentEnvironmentId) || environments[0]

    if (selectedEnvironment.id !== currentEnvironmentId) {
      setCurrentEnvironmentId(selectedEnvironment.id)
    }
    if (isEnvironmentDraft) {
      setIsEnvironmentDraft(false)
    }
    setEnvironmentName(selectedEnvironment.name)
    setEnvironmentVariablesText(
      JSON.stringify(selectedEnvironment.variables || {}, null, 2),
    )
  }, [environments, currentEnvironmentId, isEnvironmentDraft])

  useEffect(() => {
    const hasBaseUrl = Boolean(currentEnvironment.variables.base_url)
    if (!hasBaseUrl) {
      return
    }

    setTester((previous) => {
      if (previous.baseUrl && previous.baseUrl !== '{{base_url}}') {
        return previous
      }
      return {
        ...previous,
        baseUrl: '{{base_url}}',
      }
    })
  }, [currentEnvironmentId, currentEnvironment.variables.base_url])

  async function bootstrap() {
    try {
      const [overviewResponse, projectList] = await Promise.all([
        api.getOverview(),
        api.getProjects(),
      ])
      setOverview(overviewResponse)
      setProjects(projectList)
      setCurrentProjectId(projectList[0]?.id || '')
      writeFeedback(
        '工作台已就绪，可以先创建项目或导入规范。',
      )
    } catch (error) {
      writeFeedback(getErrorMessage(error, '连接后端失败。'), true)
    } finally {
      setLoading(false)
    }
  }

  async function loadProjectContext(projectId: string) {
    try {
      const [specList, environmentList, caseList, historyList] =
        await Promise.all([
          api.getSpecs(projectId),
          api.getEnvironments(projectId),
          api.getTestCases(projectId),
          api.getTestHistory(projectId),
        ])

      setSpecs(specList)
      setEnvironments(environmentList)
      setIsEnvironmentDraft(false)
      setCurrentEnvironmentId((previous) =>
        environmentList.some((item) => item.id === previous)
          ? previous
          : environmentList[0]?.id || '',
      )
      setTestCases(caseList)
      setTestHistory(historyList)
      setCurrentSpecId((previous) =>
        specList.some((item) => item.id === previous) ? previous : specList[0]?.id || '',
      )
      setFromSpecId((previous) =>
        specList.some((item) => item.id === previous) ? previous : specList[1]?.id || '',
      )
      setToSpecId((previous) =>
        specList.some((item) => item.id === previous) ? previous : specList[0]?.id || '',
      )
      setResponsePayload(null)
      setDiffPayload(null)
      setExportTitle('未导出')
      setExportText(
        '可以基于当前请求或当前规范生成 Curl、Postman Collection 和环境导出。',
      )
    } catch (error) {
      writeFeedback(getErrorMessage(error, '加载项目上下文失败。'), true)
    }
  }

  async function loadEndpointsForSpec(projectId: string, specId: string) {
    try {
      const payload = await api.getEndpoints(projectId, specId)
      setEndpoints(payload.endpoints)
      setCurrentEndpointId((previous) =>
        payload.endpoints.some((item) => item.id === previous)
          ? previous
          : payload.endpoints[0]?.id || '',
      )
    } catch (error) {
      writeFeedback(getErrorMessage(error, '加载接口列表失败。'), true)
    }
  }

  async function loadSelectedEndpoint(
    projectId: string,
    endpointId: string,
    specId: string,
  ) {
    try {
      const endpoint = await api.getEndpointDetail(projectId, endpointId, specId)
      setCurrentEndpoint(endpoint)
      setTester(buildTesterFromEndpoint(endpoint, currentEnvironment))
      setResponsePayload(null)
      setExportTitle('未导出')
      setExportText(
        '可以基于当前请求或当前规范生成 Curl、Postman Collection 和环境导出。',
      )
    } catch (error) {
      writeFeedback(getErrorMessage(error, '加载接口详情失败。'), true)
    }
  }

  async function handleCreateProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!projectName.trim()) {
      writeFeedback('项目名称不能为空。', true)
      return
    }

    try {
      await api.createProject({
        name: projectName.trim(),
        description: projectDescription.trim() || null,
      })
      const projectList = await api.getProjects()
      setProjects(projectList)
      setCurrentProjectId(projectList[0]?.id || '')
      setProjectName('')
      setProjectDescription('')
      writeFeedback('项目已创建，可以继续导入接口规范。')
    } catch (error) {
      writeFeedback(getErrorMessage(error, '创建项目失败。'), true)
    }
  }

  async function handleImportSpec(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!currentProjectId) {
      writeFeedback('请先选择项目，再导入接口规范。', true)
      return
    }
    if (!importFile) {
      writeFeedback('请先选择一个规范文件。', true)
      return
    }

    try {
      const result = await api.importSpec(currentProjectId, importFile)
      const [projectList, specList] = await Promise.all([
        api.getProjects(),
        api.getSpecs(currentProjectId),
      ])
      setProjects(projectList)
      setSpecs(specList)
      setCurrentSpecId(result.spec_id)
      setImportFile(null)
      writeFeedback(
        `已导入 ${result.title}，共解析出 ${result.endpoint_count} 个接口。`,
      )
    } catch (error) {
      writeFeedback(getErrorMessage(error, '导入规范失败。'), true)
    }
  }

  async function handleSaveEnvironment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!currentProjectId) {
      writeFeedback('请先选择项目，再保存环境变量。', true)
      return
    }

    try {
      const variables = JSON.parse(environmentVariablesText || '{}') as Record<
        string,
        string
      >
      const normalized = Object.fromEntries(
        Object.entries(variables).map(([key, value]) => [String(key), String(value)]),
      )
      const payload = {
        name: environmentName.trim() || 'default',
        variables: normalized,
      }
      const saved = currentEnvironmentId
        ? await api.updateEnvironment(currentProjectId, currentEnvironmentId, payload)
        : await api.createEnvironment(currentProjectId, payload)

      const environmentList = await api.getEnvironments(currentProjectId)
      setEnvironments(environmentList)
      setIsEnvironmentDraft(false)
      setCurrentEnvironmentId(saved.id)
      writeFeedback(`环境 "${saved.name}" 已保存。`)
    } catch (error) {
      writeFeedback(getErrorMessage(error, '保存环境失败。'), true)
    }
  }

  function handleCreateEnvironmentDraft() {
    setIsEnvironmentDraft(true)
    setCurrentEnvironmentId('')
    setEnvironmentName(`环境-${environments.length + 1}`)
    setEnvironmentVariablesText('{\n  "base_url": ""\n}')
    writeFeedback('已创建环境草稿，填写变量后保存即可。')
  }

  async function handleRunRequest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!currentProjectId) {
      writeFeedback('请先选择项目，再发送请求。', true)
      return
    }

    try {
      const payload = buildTesterPayload(tester, currentEndpointId, currentEnvironmentId)
      const result = await api.runTestRequest(currentProjectId, payload)
      setResponsePayload(result)
      setTestHistory(await api.getTestHistory(currentProjectId))
      writeFeedback(`请求完成，状态码 ${result.status_code}。`)
    } catch (error) {
      setResponsePayload(null)
      writeFeedback(getErrorMessage(error, '请求失败。'), true)
    }
  }

  async function handleSaveTestCase() {
    if (!currentProjectId) {
      writeFeedback('请先选择项目，再保存测试用例。', true)
      return
    }

    try {
      const payload = buildTesterPayload(tester, currentEndpointId, currentEnvironmentId)
      if (!tester.caseName.trim()) {
        throw new Error('测试用例名称不能为空。')
      }
      await api.saveTestCase(currentProjectId, {
        ...payload,
        name: tester.caseName.trim(),
      })
      setTestCases(await api.getTestCases(currentProjectId))
      writeFeedback(`测试用例 "${tester.caseName.trim()}" 已保存。`)
    } catch (error) {
      writeFeedback(getErrorMessage(error, '保存测试用例失败。'), true)
    }
  }

  async function handleCompareSpecs(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!currentProjectId || !fromSpecId || !toSpecId) {
      writeFeedback('请先选择两个规范版本再进行对比。', true)
      return
    }
    if (fromSpecId === toSpecId) {
      writeFeedback('请为对比选择两个不同的规范版本。', true)
      return
    }

    try {
      const diff = await api.getSpecDiff(currentProjectId, fromSpecId, toSpecId)
      setDiffPayload(diff)
      writeFeedback('版本差异已加载。')
    } catch (error) {
      setDiffPayload(null)
      writeFeedback(getErrorMessage(error, '加载版本差异失败。'), true)
    }
  }

  async function handleExportCurl() {
    if (!currentProjectId) {
      writeFeedback('请先选择项目，再导出 Curl。', true)
      return
    }

    try {
      const payload = buildTesterPayload(tester, currentEndpointId, currentEnvironmentId)
      const exported = await api.getCurlExport(currentProjectId, payload)
      setExportTitle('Curl')
      setExportText(exported.command)
      writeFeedback('Curl 命令已生成。')
    } catch (error) {
      setExportTitle('未导出')
      setExportText('生成 Curl 结果失败。')
      writeFeedback(getErrorMessage(error, '导出 Curl 失败。'), true)
    }
  }

  async function handleExportPostman() {
    if (!currentProjectId) {
      writeFeedback('请先选择项目，再导出 Postman。', true)
      return
    }

    try {
      const exported = await api.getPostmanExport(currentProjectId, currentSpecId)
      setExportTitle('Postman')
      setExportText(JSON.stringify(exported.collection, null, 2))
      writeFeedback('Postman Collection 已生成。')
    } catch (error) {
      setExportTitle('未导出')
      setExportText('生成 Postman Collection 失败。')
      writeFeedback(getErrorMessage(error, '导出 Postman Collection 失败。'), true)
    }
  }

  async function handleExportPostmanEnvironment() {
    if (!currentProjectId) {
      writeFeedback('请先选择项目，再导出环境。', true)
      return
    }

    try {
      const exported = await api.getPostmanEnvironmentExport(
        currentProjectId,
        currentEnvironmentId,
      )
      setExportTitle('Postman 环境')
      setExportText(JSON.stringify(exported.environment, null, 2))
      writeFeedback('Postman 环境文件已生成。')
    } catch (error) {
      setExportTitle('未导出')
      setExportText('生成 Postman 环境失败。')
      writeFeedback(
        getErrorMessage(error, '导出 Postman 环境失败。'),
        true,
      )
    }
  }

  function writeFeedback(message: string, isError = false) {
    setFeedback(message)
    setFeedbackError(isError)
  }

  const diffSummary = diffPayload
    ? `+${diffPayload.added.length} / -${diffPayload.removed.length} / ~${diffPayload.changed.length}`
    : '未对比'

  return (
    <div className="app-shell">
      <header className="hero">
        <p className="eyebrow">ContractFlow</p>
        <h1>接口交付与联调工作台</h1>
        <p className="hero-copy">
          把 OpenAPI 和 Swagger 文档转成一套真正可用的工作流，覆盖导入、文档浏览、
          Mock 生成、请求调试、版本对比与导出。
        </p>
        <div className="hero-meta">
          <span>React + Vite 前端</span>
          <span>FastAPI 后端</span>
          <span>SQLite 存储</span>
        </div>
      </header>

      <main className="panel-grid">
        <section className="panel panel-wide">
          <div className="panel-head">
            <h2>产品目标</h2>
            <span className="badge">{overview?.name || '加载中'}</span>
          </div>
          <p className="lead">
            {overview?.goal ||
              (loading ? '正在加载工作台概览...' : '暂时无法读取后端概览。')}
          </p>
        </section>

        <HighlightPanel title="MVP 范围" items={overview?.mvp_scope || []} />
        <HighlightPanel title="后端模块" items={overview?.backend_modules || []} />
        <HighlightPanel title="核心链路" items={overview?.architecture_flow || []} wide />

        <section className="panel">
          <div className="panel-head"><h2>创建项目</h2></div>
          <form className="stack-form" onSubmit={handleCreateProject}>
            <label><span>项目名称</span><input value={projectName} onChange={(e) => setProjectName(e.target.value)} placeholder="例如：支付接口对接" /></label>
            <label><span>项目说明</span><textarea rows={4} value={projectDescription} onChange={(e) => setProjectDescription(e.target.value)} placeholder="可选，用于补充这个联调项目的背景。" /></label>
            <button type="submit">创建项目</button>
          </form>
        </section>

        <section className="panel">
          <div className="panel-head"><h2>导入规范</h2></div>
          <form className="stack-form" onSubmit={handleImportSpec}>
            <label>
              <span>所属项目</span>
              <select value={currentProjectId} onChange={(e) => setCurrentProjectId(e.target.value)}>
                <option value="">请先创建项目</option>
                {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
              </select>
            </label>
            <label><span>OpenAPI / Swagger 文件</span><input type="file" accept=".json,.yaml,.yml" onChange={(e) => setImportFile(e.target.files?.[0] || null)} /></label>
            <button type="submit">导入规范</button>
          </form>
        </section>

        <ProjectListPanel projects={projects} />
        <EndpointListPanel endpoints={endpoints} currentEndpointId={currentEndpointId} onSelect={setCurrentEndpointId} />

        <section className="panel">
          <div className="panel-head"><h2>规范历史</h2><span className="badge">{specs.length}</span></div>
          <form className="stack-form compact-form">
            <label>
              <span>当前版本</span>
              <select value={currentSpecId} onChange={(e) => setCurrentSpecId(e.target.value)}>
                {specs.map((spec) => <option key={spec.id} value={spec.id}>{spec.title} | {spec.spec_version}</option>)}
              </select>
            </label>
          </form>
          <ul className="card-list narrow-list"><SpecItems specs={specs} /></ul>
        </section>

        <section className="panel">
          <div className="panel-head"><h2>版本对比</h2><span className="badge">{diffSummary}</span></div>
          <form className="stack-form" onSubmit={handleCompareSpecs}>
            <label>
              <span>基准版本</span>
              <select value={fromSpecId} onChange={(e) => setFromSpecId(e.target.value)}>
                <option value="">请选择较旧版本</option>
                {specs.map((spec) => <option key={spec.id} value={spec.id}>{spec.title} | {spec.spec_version}</option>)}
              </select>
            </label>
            <label>
              <span>目标版本</span>
              <select value={toSpecId} onChange={(e) => setToSpecId(e.target.value)}>
                <option value="">请选择较新版本</option>
                {specs.map((spec) => <option key={spec.id} value={spec.id}>{spec.title} | {spec.spec_version}</option>)}
              </select>
            </label>
            <button type="submit">开始对比</button>
          </form>
        </section>
        
        <section className="panel panel-wide">
          <div className="panel-head">
            <h2>接口详情</h2>
            <span className="badge">
              {currentEndpoint
                ? `${currentEndpoint.method} ${currentEndpoint.path}`
                : '未选择'}
            </span>
          </div>
          <div className="detail-shell">
            {currentEndpoint ? (
              <>
                <DetailHero
                  title={currentEndpoint.summary}
                  lines={[
                    `主标签：${currentEndpoint.tag}`,
                    `Mock 地址：/api/mock/${currentProjectId}${currentEndpoint.path.replace(/\{[^/{}]+\}/g, 'sample')}`,
                  ]}
                />
                <DetailRows
                  title="参数"
                  rows={currentEndpoint.parameters.map((parameter) => ({
                    label: `${formatLocationLabel(parameter.location)} | ${parameter.name}`,
                    value: `${formatRequiredLabel(parameter.required)}${parameter.schema_type ? ` | ${parameter.schema_type}` : ''}${parameter.description ? ` | ${parameter.description}` : ''}`,
                  }))}
                />
                {currentEndpoint.request_body ? (
                  <>
                    <DetailRows
                      title="请求体"
                      rows={[
                        {
                          label: '内容类型',
                          value:
                            currentEndpoint.request_body.content_type ||
                            'application/json',
                        },
                        {
                          label: '是否必填',
                          value: formatBooleanLabel(currentEndpoint.request_body.required),
                        },
                      ]}
                    />
                    {currentEndpoint.request_body.schema ? (
                      <DetailCode
                        title="请求体 Schema"
                        data={currentEndpoint.request_body.schema}
                      />
                    ) : null}
                  </>
                ) : null}
                {currentEndpoint.responses.map((response) => (
                  <div key={`${response.status_code}-${response.description || ''}`}>
                    <DetailRows
                      title={`响应 ${response.status_code}`}
                      rows={[
                        { label: '状态码', value: response.status_code },
                        {
                          label: '内容类型',
                          value: response.content_type || 'application/json',
                        },
                        {
                          label: '说明',
                          value: response.description || '-',
                        },
                      ]}
                    />
                    {response.schema ? (
                      <DetailCode
                        title={`响应 ${response.status_code} Schema`}
                        data={response.schema}
                      />
                    ) : null}
                  </div>
                ))}
              </>
            ) : (
              <EmptyState message="请选择一个已导入的接口查看详情。" />
            )}
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <h2>环境变量</h2>
            <span className="badge">{currentEnvironment.name || '草稿'}</span>
          </div>
          <form className="stack-form" onSubmit={handleSaveEnvironment}>
            <label>
              <span>当前环境</span>
              <select
                value={currentEnvironmentId}
                onChange={(event) => {
                  setIsEnvironmentDraft(false)
                  setCurrentEnvironmentId(event.target.value)
                }}
              >
                <option value="">创建新环境</option>
                {environments.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>环境名称</span>
              <input
                value={environmentName}
                onChange={(event) => setEnvironmentName(event.target.value)}
                placeholder="例如：default / test / prod"
              />
            </label>
            <label>
              <span>变量 JSON</span>
              <textarea
                rows={10}
                value={environmentVariablesText}
                onChange={(event) => setEnvironmentVariablesText(event.target.value)}
              />
            </label>
            <div className="button-row">
              <button type="submit">
                {currentEnvironmentId ? '更新环境' : '创建环境'}
              </button>
              <button
                type="button"
                className="secondary-button"
                onClick={handleCreateEnvironmentDraft}
              >
                新建环境
              </button>
            </div>
          </form>
        </section>

        <section className="panel">
          <div className="panel-head">
            <h2>在线调试</h2>
            <span className="badge">{tester.method || '就绪'}</span>
          </div>
          <form className="stack-form" onSubmit={handleRunRequest}>
            <label>
              <span>用例名称</span>
              <input
                value={tester.caseName}
                onChange={(event) =>
                  setTester((previous) => ({
                    ...previous,
                    caseName: event.target.value,
                  }))
                }
                placeholder="例如：获取用户详情"
              />
            </label>
            <label>
              <span>基础地址</span>
              <input
                value={tester.baseUrl}
                onChange={(event) =>
                  setTester((previous) => ({
                    ...previous,
                    baseUrl: event.target.value,
                  }))
                }
                placeholder="{{base_url}}"
              />
            </label>
            <label>
              <span>请求方法</span>
              <input
                value={tester.method}
                onChange={(event) =>
                  setTester((previous) => ({
                    ...previous,
                    method: event.target.value,
                  }))
                }
                placeholder="GET"
              />
            </label>
            <label>
              <span>请求路径</span>
              <input
                value={tester.path}
                onChange={(event) =>
                  setTester((previous) => ({
                    ...previous,
                    path: event.target.value,
                  }))
                }
                placeholder="/users/{id}"
              />
            </label>
            <label>
              <span>路径参数 JSON</span>
              <textarea
                rows={4}
                value={tester.pathParamsText}
                onChange={(event) =>
                  setTester((previous) => ({
                    ...previous,
                    pathParamsText: event.target.value,
                  }))
                }
              />
            </label>
            <label>
              <span>查询参数 JSON</span>
              <textarea
                rows={4}
                value={tester.queryParamsText}
                onChange={(event) =>
                  setTester((previous) => ({
                    ...previous,
                    queryParamsText: event.target.value,
                  }))
                }
              />
            </label>
            <label>
              <span>请求头 JSON</span>
              <textarea
                rows={5}
                value={tester.headersText}
                onChange={(event) =>
                  setTester((previous) => ({
                    ...previous,
                    headersText: event.target.value,
                  }))
                }
              />
            </label>
            <label>
              <span>请求体 JSON / 原始文本</span>
              <textarea
                rows={8}
                value={tester.bodyText}
                onChange={(event) =>
                  setTester((previous) => ({
                    ...previous,
                    bodyText: event.target.value,
                  }))
                }
              />
            </label>
            <div className="button-row">
              <button type="submit">发送请求</button>
              <button
                type="button"
                className="secondary-button"
                onClick={() => void handleSaveTestCase()}
              >
                保存用例
              </button>
            </div>
          </form>
        </section>

        <SelectableListPanel
          title="已保存用例"
          count={testCases.length}
          items={testCases.map((item) => ({
            id: item.id,
            badge: item.method,
            title: item.name,
            copy: item.path,
            onSelect: () => {
              setTester(testerStateFromCase(item))
              if (item.environment_id) {
                setIsEnvironmentDraft(false)
                setCurrentEnvironmentId(item.environment_id)
              }
              writeFeedback(`已加载测试用例 "${item.name}"。`)
            },
          }))}
        />

        <section className="panel panel-wide">
          <div className="panel-head">
            <h2>响应结果</h2>
            <span className="badge">
              {responsePayload ? responsePayload.status_code : '未执行'}
            </span>
          </div>
          <div className="detail-shell">
            {responsePayload ? (
              <>
                <DetailRows
                  title="请求摘要"
                  rows={[
                    { label: '请求方法', value: responsePayload.request_method },
                    { label: '最终 URL', value: responsePayload.final_url },
                  ]}
                />
                <DetailCode title="请求头" data={responsePayload.request_headers} />
                {responsePayload.request_body !== null && responsePayload.request_body !== '' ? (
                  <DetailCode title="请求体" data={responsePayload.request_body} />
                ) : null}
                <DetailCode title="响应头" data={responsePayload.response_headers} />
                <DetailCode title="响应体" data={responsePayload.response_body} />
              </>
            ) : (
              <EmptyState message="选择接口并发送请求后，这里会展示实时响应结果。" />
            )}
          </div>
        </section>

        <SelectableListPanel
          title="测试历史"
          count={testHistory.length}
          items={testHistory.map((item) => ({
            id: item.id,
            badge: item.method,
            title: item.path,
            copy: `${item.status_code} | ${item.final_url}`,
            onSelect: () => {
              setTester(testerStateFromHistory(item))
              if (item.environment_id) {
                setIsEnvironmentDraft(false)
                setCurrentEnvironmentId(item.environment_id)
              }
              setResponsePayload({
                final_url: item.final_url,
                request_method: item.method,
                request_headers: item.request_headers_snapshot,
                request_body: item.request_body_snapshot,
                status_code: item.status_code,
                response_headers: item.response_headers,
                response_body: item.response_body,
              })
              writeFeedback(`已加载历史记录 ${item.method} ${item.path}。`)
            },
          }))}
        />

        <section className="panel panel-wide">
          <div className="panel-head">
            <h2>导出能力</h2>
            <span className="badge">{exportTitle}</span>
          </div>
          <div className="button-row export-row">
            <button type="button" onClick={() => void handleExportCurl()}>
              生成 Curl
            </button>
            <button
              type="button"
              className="secondary-button"
              onClick={() => void handleExportPostman()}
            >
              生成 Postman
            </button>
            <button
              type="button"
              className="secondary-button"
              onClick={() => void handleExportPostmanEnvironment()}
            >
              导出环境
            </button>
          </div>
          <div className="detail-shell">
            <DetailCode title={exportTitle} data={exportText} />
          </div>
        </section>

        <section className="panel panel-wide">
          <div className="panel-head">
            <h2>变更结果</h2>
          </div>
          <div className="detail-shell">
            {diffPayload ? (
              <>
                <DetailRows
                  title="新增"
                  rows={diffPayload.added.map((item) => ({
                    label: `${item.method} ${item.path}`,
                    value: `${item.summary} | ${item.details}`,
                  }))}
                />
                <DetailRows
                  title="删除"
                  rows={diffPayload.removed.map((item) => ({
                    label: `${item.method} ${item.path}`,
                    value: `${item.summary} | ${item.details}`,
                  }))}
                />
                <DetailRows
                  title="变更"
                  rows={diffPayload.changed.map((item) => ({
                    label: `${item.method} ${item.path}`,
                    value: `${item.summary} | ${item.details}`,
                  }))}
                />
              </>
            ) : (
              <EmptyState message="同一项目至少导入两个规范版本后，才能在这里查看差异。" />
            )}
          </div>
        </section>
      </main>

      <section className="panel feedback-panel">
        <div className="panel-head">
          <h2>操作反馈</h2>
        </div>
        <p className={`lead ${feedbackError ? 'lead-error' : ''}`}>{feedback}</p>
      </section>
    </div>
  )
}

export default App
