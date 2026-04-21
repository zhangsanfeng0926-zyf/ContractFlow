import type { EndpointSummary, HighlightItem, ProjectSummary, SpecSummary } from './types'

export function HighlightPanel({
  title,
  items,
  wide = false,
}: {
  title: string
  items: HighlightItem[]
  wide?: boolean
}) {
  return (
    <section className={`panel ${wide ? 'panel-wide' : ''}`}>
      <div className="panel-head">
        <h2>{title}</h2>
      </div>
      <ul className="card-list">
        {items.length ? (
          items.map((item) => (
            <li key={`${title}-${item.title}`}>
              <p className="item-title">{item.title}</p>
              <p className="item-copy">{item.description}</p>
            </li>
          ))
        ) : (
          <li>
            <p className="item-title">暂无内容</p>
          </li>
        )}
      </ul>
    </section>
  )
}

export function ProjectListPanel({ projects }: { projects: ProjectSummary[] }) {
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>项目</h2>
        <span className="badge">{projects.length}</span>
      </div>
      <ul className="card-list narrow-list">
        {projects.length ? (
          projects.map((project) => (
            <li key={project.id}>
              <p className="item-title">{project.name}</p>
              <p className="item-copy">
                {project.latest_spec_title
                  ? `${project.latest_spec_title} | ${project.latest_spec_version} | ${project.latest_endpoint_count} 个接口`
                  : project.description || '还没有导入接口规范'}
              </p>
            </li>
          ))
        ) : (
          <li>
            <p className="item-title">暂无内容</p>
          </li>
        )}
      </ul>
    </section>
  )
}

export function EndpointListPanel({
  endpoints,
  currentEndpointId,
  onSelect,
}: {
  endpoints: EndpointSummary[]
  currentEndpointId: string
  onSelect: (value: string) => void
}) {
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>接口列表</h2>
        <span className="badge">{endpoints.length}</span>
      </div>
      <ul className="card-list endpoint-list">
        {endpoints.length ? (
          endpoints.map((endpoint) => (
            <li key={endpoint.id}>
              <button
                type="button"
                className={`endpoint-button ${endpoint.id === currentEndpointId ? 'active' : ''}`}
                onClick={() => onSelect(endpoint.id)}
              >
                <span className={`endpoint-method endpoint-method-${endpoint.method.toLowerCase()}`}>
                  {endpoint.method}
                </span>
                <span className="endpoint-path">{endpoint.path}</span>
                <span className="endpoint-summary">
                  {endpoint.summary} | {endpoint.tag}
                </span>
              </button>
            </li>
          ))
        ) : (
          <li>
            <p className="item-title">暂无内容</p>
          </li>
        )}
      </ul>
    </section>
  )
}

export function SelectableListPanel({
  title,
  count,
  items,
}: {
  title: string
  count: number
  items: {
    id: string
    badge: string
    title: string
    copy: string
    onSelect: () => void
  }[]
}) {
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>{title}</h2>
        <span className="badge">{count}</span>
      </div>
      <ul className="card-list narrow-list">
        {items.length ? (
          items.map((item) => (
            <li key={item.id} className="list-button-wrap">
              <button type="button" className="list-button" onClick={item.onSelect}>
                <span className={`endpoint-method endpoint-method-${item.badge.toLowerCase()}`}>
                  {item.badge}
                </span>
                <span className="endpoint-path">{item.title}</span>
                <span className="endpoint-summary">{item.copy}</span>
              </button>
            </li>
          ))
        ) : (
          <li>
            <p className="item-title">暂无内容</p>
          </li>
        )}
      </ul>
    </section>
  )
}

export function DetailHero({ title, lines }: { title: string; lines: string[] }) {
  return (
    <div className="detail-card detail-card-hero">
      <h3>{title}</h3>
      {lines.map((line) => (
        <p key={line} className="detail-copy">
          {line}
        </p>
      ))}
    </div>
  )
}

export function DetailRows({
  title,
  rows,
}: {
  title: string
  rows: { label: string; value: string }[]
}) {
  return (
    <div className="detail-card">
      <h3>{title}</h3>
      {rows.length ? (
        <ul className="detail-list">
          {rows.map((row) => (
            <li key={`${title}-${row.label}-${row.value}`}>
              <strong>{row.label}</strong>
              <span>{row.value}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="detail-copy">暂无</p>
      )}
    </div>
  )
}

export function DetailCode({
  title,
  data,
}: {
  title: string
  data: unknown
}) {
  return (
    <div className="detail-card">
      <h3>{title}</h3>
      <pre>{typeof data === 'string' ? data : JSON.stringify(data, null, 2)}</pre>
    </div>
  )
}

export function EmptyState({ message }: { message: string }) {
  return <div className="empty-state">{message}</div>
}

export function SpecItems({ specs }: { specs: SpecSummary[] }) {
  if (!specs.length) {
    return (
      <li>
        <p className="item-title">暂无内容</p>
      </li>
    )
  }

  return specs.map((spec) => (
    <li key={spec.id}>
      <p className="item-title">
        {spec.title} ({spec.spec_version})
      </p>
      <p className="item-copy">
        {spec.filename} | {spec.endpoint_count} 个接口
      </p>
    </li>
  ))
}
