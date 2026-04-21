const state = {
  currentProjectId: "",
  currentSpecId: "",
  currentEndpointId: "",
  currentEndpoint: null,
  endpoints: [],
  testCases: [],
  testHistory: [],
  specs: [],
  environment: {
    name: "default",
    variables: {},
  },
};

async function fetchJson(url, options) {
  const response = await fetch(url, options);
  const contentType = response.headers.get("content-type") || "";
  const data = contentType.includes("application/json") ? await response.json() : null;

  if (!response.ok) {
    throw new Error(data?.detail || "Request failed");
  }

  return data;
}

async function loadOverview() {
  return fetchJson("/api/overview");
}

async function loadProjects() {
  return fetchJson("/api/projects");
}

async function loadEndpoints(projectId, specId = "") {
  const query = specId ? `?spec_id=${encodeURIComponent(specId)}` : "";
  return fetchJson(`/api/projects/${projectId}/endpoints${query}`);
}

async function loadEndpointDetail(projectId, endpointId, specId = "") {
  const query = specId ? `?spec_id=${encodeURIComponent(specId)}` : "";
  return fetchJson(`/api/projects/${projectId}/endpoints/${endpointId}${query}`);
}

async function loadSpecs(projectId) {
  return fetchJson(`/api/projects/${projectId}/specs`);
}

async function loadEnvironment(projectId) {
  return fetchJson(`/api/projects/${projectId}/environment`);
}

async function saveEnvironment(projectId, payload) {
  return fetchJson(`/api/projects/${projectId}/environment`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

async function runTestRequest(projectId, payload) {
  return fetchJson(`/api/projects/${projectId}/test-request`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

async function loadTestCases(projectId) {
  return fetchJson(`/api/projects/${projectId}/test-cases`);
}

async function loadTestHistory(projectId) {
  return fetchJson(`/api/projects/${projectId}/test-history`);
}

async function saveTestCase(projectId, payload) {
  return fetchJson(`/api/projects/${projectId}/test-cases`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

async function loadSpecDiff(projectId, fromSpecId, toSpecId) {
  const query = new URLSearchParams({ from_spec_id: fromSpecId, to_spec_id: toSpecId });
  return fetchJson(`/api/projects/${projectId}/spec-diff?${query.toString()}`);
}

async function exportCurl(projectId, payload) {
  return fetchJson(`/api/projects/${projectId}/export/curl`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

async function exportPostman(projectId, specId) {
  const query = specId ? `?spec_id=${encodeURIComponent(specId)}` : "";
  return fetchJson(`/api/projects/${projectId}/export/postman${query}`);
}

function renderList(containerId, items) {
  const container = document.getElementById(containerId);
  container.innerHTML = "";

  if (!items.length) {
    const li = document.createElement("li");
    const title = document.createElement("p");
    title.className = "item-title";
    title.textContent = "Nothing here yet";
    li.appendChild(title);
    container.appendChild(li);
    return;
  }

  items.forEach((item) => {
    const li = document.createElement("li");
    const title = document.createElement("p");
    title.className = "item-title";
    title.textContent = item.title;

    const copy = document.createElement("p");
    copy.className = "item-copy";
    copy.textContent = item.description;

    li.appendChild(title);
    li.appendChild(copy);
    container.appendChild(li);
  });
}

function setFeedback(message, isError = false) {
  const feedback = document.getElementById("feedback");
  feedback.textContent = message;
  feedback.style.color = isError ? "#aa2c2c" : "";
}

function renderProjects(projects) {
  document.getElementById("project-count").textContent = String(projects.length);

  renderList(
    "project-list",
    projects.map((project) => ({
      title: project.name,
      description: project.latest_spec_title
        ? `${project.latest_spec_title} | ${project.latest_spec_version} | ${project.latest_endpoint_count} endpoints`
        : project.description || "No imported specification yet",
    })),
  );

  const select = document.getElementById("project-select");
  const previousValue = state.currentProjectId || select.value;
  select.innerHTML = "";

  if (!projects.length) {
    const emptyOption = document.createElement("option");
    emptyOption.value = "";
    emptyOption.textContent = "Create a project first";
    select.appendChild(emptyOption);
    state.currentProjectId = "";
    return;
  }

  projects.forEach((project) => {
    const option = document.createElement("option");
    option.value = project.id;
    option.textContent = project.name;
    select.appendChild(option);
  });

  const stillExists = projects.some((project) => project.id === previousValue);
  state.currentProjectId = stillExists ? previousValue : projects[0].id;
  select.value = state.currentProjectId;
}

function renderEndpoints(endpoints) {
  state.endpoints = endpoints;
  document.getElementById("endpoint-count").textContent = String(endpoints.length);

  const container = document.getElementById("endpoint-list");
  container.innerHTML = "";

  if (!endpoints.length) {
    renderList("endpoint-list", []);
    return;
  }

  endpoints.forEach((endpoint) => {
    const li = document.createElement("li");
    li.className = "endpoint-item";

    const button = document.createElement("button");
    button.type = "button";
    button.className = "endpoint-button";
    button.dataset.endpointId = endpoint.id;
    button.innerHTML = `
      <span class="endpoint-method endpoint-method-${endpoint.method.toLowerCase()}">${endpoint.method}</span>
      <span class="endpoint-path">${endpoint.path}</span>
      <span class="endpoint-summary">${endpoint.summary} | ${endpoint.tag}</span>
    `;

    if (endpoint.id === state.currentEndpointId) {
      button.classList.add("active");
    }

    li.appendChild(button);
    container.appendChild(li);
  });
}

function renderTestCases(testCases) {
  state.testCases = testCases;
  document.getElementById("test-case-count").textContent = String(testCases.length);

  const container = document.getElementById("test-case-list");
  container.innerHTML = "";

  if (!testCases.length) {
    renderList("test-case-list", []);
    return;
  }

  testCases.forEach((testCase) => {
    const li = document.createElement("li");
    li.className = "test-case-item";

    const button = document.createElement("button");
    button.type = "button";
    button.className = "test-case-button";
    button.dataset.testCaseId = testCase.id;
    button.innerHTML = `
      <span class="endpoint-method endpoint-method-${testCase.method.toLowerCase()}">${testCase.method}</span>
      <span class="endpoint-path">${testCase.name}</span>
      <span class="endpoint-summary">${testCase.path}</span>
    `;

    li.appendChild(button);
    container.appendChild(li);
  });
}

function renderTestHistory(testHistory) {
  state.testHistory = testHistory;
  document.getElementById("history-count").textContent = String(testHistory.length);

  const container = document.getElementById("history-list");
  container.innerHTML = "";

  if (!testHistory.length) {
    renderList("history-list", []);
    return;
  }

  testHistory.forEach((item) => {
    const li = document.createElement("li");
    li.className = "test-case-item";

    const button = document.createElement("button");
    button.type = "button";
    button.className = "test-case-button";
    button.dataset.historyId = item.id;
    button.innerHTML = `
      <span class="endpoint-method endpoint-method-${item.method.toLowerCase()}">${item.method}</span>
      <span class="endpoint-path">${item.path}</span>
      <span class="endpoint-summary">${item.status_code} | ${item.final_url}</span>
    `;

    li.appendChild(button);
    container.appendChild(li);
  });
}

function renderSpecs(specs) {
  state.specs = specs;
  document.getElementById("spec-count").textContent = String(specs.length);

  renderList(
    "spec-list",
    specs.map((spec) => ({
      title: `${spec.title} (${spec.spec_version})`,
      description: `${spec.filename} | ${spec.endpoint_count} endpoints`,
    })),
  );

  const fromSelect = document.getElementById("from-spec-select");
  const toSelect = document.getElementById("to-spec-select");
  const activeSelect = document.getElementById("active-spec-select");
  const previousFrom = fromSelect.value;
  const previousTo = toSelect.value;
  const previousActive = state.currentSpecId || activeSelect.value;

  fromSelect.innerHTML = '<option value="">Choose an older spec</option>';
  toSelect.innerHTML = '<option value="">Choose a newer spec</option>';
  activeSelect.innerHTML = '<option value="">Use latest imported spec</option>';

  specs.forEach((spec) => {
    const fromOption = document.createElement("option");
    fromOption.value = spec.id;
    fromOption.textContent = `${spec.title} | ${spec.spec_version}`;
    fromSelect.appendChild(fromOption);

    const toOption = document.createElement("option");
    toOption.value = spec.id;
    toOption.textContent = `${spec.title} | ${spec.spec_version}`;
    toSelect.appendChild(toOption);

    const activeOption = document.createElement("option");
    activeOption.value = spec.id;
    activeOption.textContent = `${spec.title} | ${spec.spec_version}`;
    activeSelect.appendChild(activeOption);
  });

  if (specs.some((spec) => spec.id === previousFrom)) {
    fromSelect.value = previousFrom;
  }
  if (specs.some((spec) => spec.id === previousTo)) {
    toSelect.value = previousTo;
  }
  if (specs.some((spec) => spec.id === previousActive)) {
    activeSelect.value = previousActive;
    state.currentSpecId = previousActive;
  } else {
    activeSelect.value = "";
    state.currentSpecId = "";
  }

  if (specs.length >= 2 && !fromSelect.value && !toSelect.value) {
    fromSelect.value = specs[1].id;
    toSelect.value = specs[0].id;
  }
}

function createJsonBlock(title, data) {
  const wrapper = document.createElement("div");
  wrapper.className = "detail-card";

  const heading = document.createElement("h3");
  heading.textContent = title;
  wrapper.appendChild(heading);

  const pre = document.createElement("pre");
  pre.textContent = JSON.stringify(data, null, 2);
  wrapper.appendChild(pre);
  return wrapper;
}

function createKeyValueBlock(title, rows) {
  const wrapper = document.createElement("div");
  wrapper.className = "detail-card";

  const heading = document.createElement("h3");
  heading.textContent = title;
  wrapper.appendChild(heading);

  if (!rows.length) {
    const empty = document.createElement("p");
    empty.className = "detail-copy";
    empty.textContent = "None";
    wrapper.appendChild(empty);
    return wrapper;
  }

  const list = document.createElement("ul");
  list.className = "detail-list";

  rows.forEach((row) => {
    const item = document.createElement("li");
    item.innerHTML = `<strong>${row.label}</strong><span>${row.value}</span>`;
    list.appendChild(item);
  });

  wrapper.appendChild(list);
  return wrapper;
}

function buildSampleFromSchema(schema) {
  if (!schema || typeof schema !== "object") {
    return {};
  }

  if (schema.example !== undefined) return schema.example;
  if (schema.default !== undefined) return schema.default;
  if (Array.isArray(schema.enum) && schema.enum.length) return schema.enum[0];
  if (schema.type === "string") return "string";
  if (schema.type === "integer") return 1;
  if (schema.type === "number") return 1.0;
  if (schema.type === "boolean") return true;
  if (schema.type === "array") return [buildSampleFromSchema(schema.items || {})];

  const properties = schema.properties || {};
  const result = {};
  Object.keys(properties).forEach((key) => {
    result[key] = buildSampleFromSchema(properties[key]);
  });
  return result;
}

function renderEndpointDetail(endpoint) {
  state.currentEndpoint = endpoint;

  const detail = document.getElementById("endpoint-detail");
  const methodBadge = document.getElementById("detail-method");
  methodBadge.textContent = `${endpoint.method} ${endpoint.path}`;

  detail.className = "detail-shell";
  detail.innerHTML = "";

  const mockPath = `/api/mock/${state.currentProjectId}${endpoint.path.replace(/\{[^/{}]+\}/g, "sample")}`;
  const summary = document.createElement("div");
  summary.className = "detail-card detail-card-hero";
  summary.innerHTML = `
    <h3>${endpoint.summary}</h3>
    <p class="detail-copy">Primary tag: ${endpoint.tag}</p>
    <p class="detail-copy">Mock URL: ${mockPath}</p>
  `;
  detail.appendChild(summary);

  const parameterRows = endpoint.parameters.map((parameter) => ({
    label: `${parameter.location} | ${parameter.name}`,
    value: `${parameter.required ? "required" : "optional"}${parameter.schema_type ? ` | ${parameter.schema_type}` : ""}${parameter.description ? ` | ${parameter.description}` : ""}`,
  }));
  detail.appendChild(createKeyValueBlock("Parameters", parameterRows));

  if (endpoint.request_body) {
    const bodyRows = [
      { label: "Content Type", value: endpoint.request_body.content_type || "application/json" },
      { label: "Required", value: endpoint.request_body.required ? "true" : "false" },
    ];
    detail.appendChild(createKeyValueBlock("Request Body", bodyRows));
    if (endpoint.request_body.schema) {
      detail.appendChild(createJsonBlock("Request Body Schema", endpoint.request_body.schema));
    }
  }

  endpoint.responses.forEach((responseItem) => {
    const rows = [
      { label: "Status", value: responseItem.status_code },
      { label: "Content Type", value: responseItem.content_type || "application/json" },
      { label: "Description", value: responseItem.description || "-" },
    ];
    detail.appendChild(createKeyValueBlock(`Response ${responseItem.status_code}`, rows));
    if (responseItem.schema) {
      detail.appendChild(createJsonBlock(`Response ${responseItem.status_code} Schema`, responseItem.schema));
    }
  });

  syncTesterWithEndpoint(endpoint);
}

function renderEmptyDetail(message = "Select an imported endpoint to inspect its detail.") {
  state.currentEndpoint = null;
  const detail = document.getElementById("endpoint-detail");
  const methodBadge = document.getElementById("detail-method");
  methodBadge.textContent = "No selection";
  detail.className = "detail-shell empty-state";
  detail.textContent = message;
}

function renderEnvironment(environment) {
  state.environment = environment;
  document.getElementById("environment-name").value = environment.name || "default";
  document.getElementById("environment-variables").value = JSON.stringify(environment.variables || {}, null, 2);
  document.getElementById("environment-name-badge").textContent = environment.name || "default";
}

function syncTesterWithEndpoint(endpoint) {
  const pathParams = {};
  const headerParams = {};
  const queryParams = {};

  endpoint.parameters.filter((item) => item.location === "path").forEach((item) => {
    pathParams[item.name] = item.schema_type === "integer" ? "1" : "sample";
  });
  endpoint.parameters.filter((item) => item.location === "header").forEach((item) => {
    headerParams[item.name] = item.required ? "value" : "";
  });
  endpoint.parameters.filter((item) => item.location === "query").forEach((item) => {
    queryParams[item.name] = item.required ? "value" : "";
  });

  document.getElementById("tester-method").value = endpoint.method;
  document.getElementById("tester-method-badge").textContent = endpoint.method;
  document.getElementById("tester-path").value = endpoint.path;
  document.getElementById("tester-path-params").value = JSON.stringify(pathParams, null, 2);
  document.getElementById("tester-query-params").value = JSON.stringify(queryParams, null, 2);
  document.getElementById("tester-headers").value = JSON.stringify(headerParams, null, 2);

  const schema = endpoint.request_body?.schema || null;
  document.getElementById("tester-body").value = schema ? JSON.stringify(buildSampleFromSchema(schema), null, 2) : "";

  if (!document.getElementById("tester-base-url").value && state.environment.variables?.base_url) {
    document.getElementById("tester-base-url").value = "{{base_url}}";
  }

  if (!document.getElementById("tester-case-name").value) {
    document.getElementById("tester-case-name").value = endpoint.summary;
  }
}

function renderResponse(result) {
  const viewer = document.getElementById("response-viewer");
  const statusBadge = document.getElementById("response-status");
  statusBadge.textContent = String(result.status_code);
  viewer.className = "detail-shell";
  viewer.innerHTML = "";

  viewer.appendChild(
    createKeyValueBlock("Request Summary", [
      { label: "Method", value: result.request_method },
      { label: "Final URL", value: result.final_url },
    ]),
  );
  viewer.appendChild(createJsonBlock("Request Headers", result.request_headers || {}));
  if (result.request_body !== null && result.request_body !== "") {
    viewer.appendChild(createJsonBlock("Request Body", result.request_body));
  }
  viewer.appendChild(createJsonBlock("Response Headers", result.response_headers || {}));
  viewer.appendChild(createJsonBlock("Response Body", result.response_body));
}

function renderEmptyResponse(message = "Choose an endpoint and send a request to inspect the live response here.") {
  const viewer = document.getElementById("response-viewer");
  const statusBadge = document.getElementById("response-status");
  statusBadge.textContent = "Idle";
  viewer.className = "detail-shell empty-state";
  viewer.textContent = message;
}

function renderDiff(diff) {
  const viewer = document.getElementById("diff-viewer");
  const badge = document.getElementById("diff-summary");
  badge.textContent = `+${diff.added.length} / -${diff.removed.length} / ~${diff.changed.length}`;
  viewer.className = "detail-shell";
  viewer.innerHTML = "";

  const sections = [
    { title: "Added", items: diff.added, copy: "No added endpoints." },
    { title: "Removed", items: diff.removed, copy: "No removed endpoints." },
    { title: "Changed", items: diff.changed, copy: "No changed endpoints." },
  ];

  sections.forEach((section) => {
    const rows = section.items.map((item) => ({
      label: `${item.method} ${item.path}`,
      value: `${item.summary} | ${item.details}`,
    }));
    viewer.appendChild(createKeyValueBlock(section.title, rows.length ? rows : [{ label: section.copy, value: "" }]));
  });
}

function renderEmptyDiff(message = "Import at least two specs for a project, then compare them here.") {
  const viewer = document.getElementById("diff-viewer");
  const badge = document.getElementById("diff-summary");
  badge.textContent = "Idle";
  viewer.className = "detail-shell empty-state";
  viewer.textContent = message;
}

function renderExport(title, data) {
  const viewer = document.getElementById("export-viewer");
  const badge = document.getElementById("export-status");
  badge.textContent = title;
  viewer.className = "detail-shell";
  viewer.innerHTML = "";
  viewer.appendChild(createJsonBlock(title, data));
}

function renderEmptyExport(message = "Generate curl or Postman output from the current request or latest imported spec.") {
  const viewer = document.getElementById("export-viewer");
  const badge = document.getElementById("export-status");
  badge.textContent = "Idle";
  viewer.className = "detail-shell empty-state";
  viewer.textContent = message;
}

function parseObjectInput(rawText, label) {
  const text = rawText.trim();
  if (!text) return {};

  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed;
    }
  } catch {
    throw new Error(`${label} must be valid JSON.`);
  }

  throw new Error(`${label} must be a JSON object.`);
}

function parseBodyInput(rawText) {
  const text = rawText.trim();
  if (!text) return null;

  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function collectTesterPayload() {
  const pathParams = parseObjectInput(document.getElementById("tester-path-params").value, "Path params");
  const queryParams = parseObjectInput(document.getElementById("tester-query-params").value, "Query params");
  const headers = parseObjectInput(document.getElementById("tester-headers").value, "Headers");

  return {
    name: document.getElementById("tester-case-name").value.trim(),
    endpoint_id: state.currentEndpointId || null,
    base_url: document.getElementById("tester-base-url").value.trim(),
    method: document.getElementById("tester-method").value.trim(),
    path: document.getElementById("tester-path").value.trim(),
    path_params: pathParams,
    query_params: queryParams,
    headers,
    body: parseBodyInput(document.getElementById("tester-body").value),
  };
}

function loadTestCaseIntoTester(testCase) {
  document.getElementById("tester-case-name").value = testCase.name || "";
  document.getElementById("tester-base-url").value = testCase.base_url || "";
  document.getElementById("tester-method").value = testCase.method || "";
  document.getElementById("tester-method-badge").textContent = testCase.method || "Ready";
  document.getElementById("tester-path").value = testCase.path || "";
  document.getElementById("tester-path-params").value = JSON.stringify(testCase.path_params || {}, null, 2);
  document.getElementById("tester-query-params").value = JSON.stringify(testCase.query_params || {}, null, 2);
  document.getElementById("tester-headers").value = JSON.stringify(testCase.headers || {}, null, 2);
  document.getElementById("tester-body").value =
    testCase.body === null || testCase.body === undefined
      ? ""
      : typeof testCase.body === "string"
        ? testCase.body
        : JSON.stringify(testCase.body, null, 2);
}

async function refreshProjectsAndSelection() {
  const projects = await loadProjects();
  renderProjects(projects);

  if (!state.currentProjectId) {
    renderEndpoints([]);
    renderTestCases([]);
    renderTestHistory([]);
    renderSpecs([]);
    renderEmptyDetail();
    renderEnvironment({ name: "default", variables: {} });
    renderEmptyResponse();
    renderEmptyDiff();
    renderEmptyExport();
    return;
  }

  const [environment, testCases, testHistory, specs] = await Promise.all([
    loadEnvironment(state.currentProjectId),
    loadTestCases(state.currentProjectId),
    loadTestHistory(state.currentProjectId),
    loadSpecs(state.currentProjectId),
  ]);

  renderEnvironment(environment);
  renderTestCases(testCases);
  renderTestHistory(testHistory);
  renderSpecs(specs);
  const activeSpecId = state.currentSpecId || specs[0]?.id || "";
  if (activeSpecId && !state.currentSpecId) {
    state.currentSpecId = activeSpecId;
    document.getElementById("active-spec-select").value = activeSpecId;
  }

  const endpointPayload = await loadEndpoints(state.currentProjectId, state.currentSpecId);
  const endpoints = endpointPayload.endpoints || [];
  state.currentEndpointId = endpoints[0]?.id || "";
  renderEndpoints(endpoints);

  if (state.currentEndpointId) {
    const detail = await loadEndpointDetail(state.currentProjectId, state.currentEndpointId, state.currentSpecId);
    renderEndpointDetail(detail);
    renderEndpoints(endpoints);
  } else {
    renderEmptyDetail("This project has no imported endpoints yet.");
  }

  renderEmptyResponse();
  renderEmptyDiff(specs.length >= 2 ? "Choose two spec versions to compare." : "Import at least two specs for a project, then compare them here.");
  renderEmptyExport();
}

async function handleProjectSubmit(event) {
  event.preventDefault();
  const name = document.getElementById("project-name").value.trim();
  const description = document.getElementById("project-description").value.trim();

  if (!name) {
    setFeedback("Project name is required.", true);
    return;
  }

  await fetchJson("/api/projects", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, description: description || null }),
  });

  document.getElementById("project-form").reset();
  setFeedback("Project created. Import a spec file when you are ready.");
  await refreshProjectsAndSelection();
}

async function handleSpecSubmit(event) {
  event.preventDefault();
  const projectId = document.getElementById("project-select").value;
  const fileInput = document.getElementById("spec-file");

  if (!projectId) {
    setFeedback("Choose a project before importing a spec.", true);
    return;
  }
  if (!fileInput.files.length) {
    setFeedback("Choose a spec file first.", true);
    return;
  }

  const formData = new FormData();
  formData.append("file", fileInput.files[0]);
  const data = await fetchJson(`/api/projects/${projectId}/specs/import`, {
    method: "POST",
    body: formData,
  });

  state.currentProjectId = projectId;
  state.currentEndpointId = data.endpoints[0]?.id || "";
  renderEndpoints(data.endpoints || []);

  if (state.currentEndpointId) {
    const detail = await loadEndpointDetail(projectId, state.currentEndpointId, state.currentSpecId);
    renderEndpointDetail(detail);
    renderEndpoints(data.endpoints || []);
  } else {
    renderEmptyDetail("The spec imported successfully, but no endpoints were found.");
  }

  const [environment, testCases] = await Promise.all([
    loadEnvironment(projectId),
    loadTestCases(projectId),
  ]);
  renderEnvironment(environment);
  renderTestCases(testCases);
  renderTestHistory(await loadTestHistory(projectId));
  const specs = await loadSpecs(projectId);
  renderSpecs(specs);
  state.currentSpecId = specs[0]?.id || "";
  document.getElementById("active-spec-select").value = state.currentSpecId;
  renderEmptyResponse();
  renderEmptyDiff();
  renderEmptyExport();
  setFeedback(`Imported ${data.title} with ${data.endpoint_count} parsed endpoints.`);
  renderProjects(await loadProjects());
}

async function handleProjectChange(event) {
  state.currentProjectId = event.target.value;
  state.currentSpecId = "";
  state.currentEndpointId = "";

  if (!state.currentProjectId) {
    renderEndpoints([]);
    renderTestCases([]);
    renderTestHistory([]);
    renderSpecs([]);
    renderEmptyDetail();
    renderEnvironment({ name: "default", variables: {} });
    renderEmptyResponse();
    renderEmptyDiff();
    renderEmptyExport();
    return;
  }

  const [environment, testCases, testHistory, specs] = await Promise.all([
    loadEnvironment(state.currentProjectId),
    loadTestCases(state.currentProjectId),
    loadTestHistory(state.currentProjectId),
    loadSpecs(state.currentProjectId),
  ]);

  renderEnvironment(environment);
  renderTestCases(testCases);
  renderTestHistory(testHistory);
  renderSpecs(specs);
  state.currentSpecId = specs[0]?.id || "";
  document.getElementById("active-spec-select").value = state.currentSpecId;
  const endpointPayload = await loadEndpoints(state.currentProjectId, state.currentSpecId);
  const endpoints = endpointPayload.endpoints || [];
  state.currentEndpointId = endpoints[0]?.id || "";
  renderEndpoints(endpoints);

  if (state.currentEndpointId) {
    const detail = await loadEndpointDetail(state.currentProjectId, state.currentEndpointId, state.currentSpecId);
    renderEndpointDetail(detail);
    renderEndpoints(endpoints);
  } else {
    renderEmptyDetail("This project has no imported endpoints yet.");
  }

  renderEmptyResponse();
  renderEmptyDiff(specs.length >= 2 ? "Choose two spec versions to compare." : "Import at least two specs for a project, then compare them here.");
  renderEmptyExport();
}

async function handleEndpointClick(event) {
  const button = event.target.closest(".endpoint-button");
  if (!button || !state.currentProjectId) return;

  state.currentEndpointId = button.dataset.endpointId;
  const detail = await loadEndpointDetail(state.currentProjectId, state.currentEndpointId, state.currentSpecId);
  renderEndpointDetail(detail);
  renderEndpoints(state.endpoints);
  renderEmptyResponse("Endpoint changed. Send a request to refresh the response viewer.");
}

async function handleActiveSpecChange(event) {
  state.currentSpecId = event.target.value;
  state.currentEndpointId = "";

  if (!state.currentProjectId) {
    renderEndpoints([]);
    renderEmptyDetail();
    renderEmptyExport();
    return;
  }

  const endpointPayload = await loadEndpoints(state.currentProjectId, state.currentSpecId);
  const endpoints = endpointPayload.endpoints || [];
  state.currentEndpointId = endpoints[0]?.id || "";
  renderEndpoints(endpoints);

  if (state.currentEndpointId) {
    const detail = await loadEndpointDetail(state.currentProjectId, state.currentEndpointId, state.currentSpecId);
    renderEndpointDetail(detail);
    renderEndpoints(endpoints);
  } else {
    renderEmptyDetail("This spec version has no parsed endpoints.");
  }

  renderEmptyResponse("Spec version changed. Send a request to refresh the response viewer.");
  renderEmptyExport("Generate curl or Postman output from the current request or selected spec.");
}

async function handleEnvironmentSubmit(event) {
  event.preventDefault();

  if (!state.currentProjectId) {
    setFeedback("Create or choose a project before saving environment variables.", true);
    return;
  }

  const name = document.getElementById("environment-name").value.trim() || "default";
  let variables;
  try {
    variables = parseObjectInput(document.getElementById("environment-variables").value, "Environment variables");
  } catch (error) {
    setFeedback(error.message, true);
    return;
  }

  const environment = await saveEnvironment(state.currentProjectId, { name, variables });
  renderEnvironment(environment);
  setFeedback(`Environment "${environment.name}" saved.`);
}

async function handleTesterSubmit(event) {
  event.preventDefault();

  if (!state.currentProjectId) {
    setFeedback("Choose a project before sending a request.", true);
    return;
  }

  try {
    const payload = collectTesterPayload();
    if (!payload.base_url || !payload.method || !payload.path) {
      setFeedback("Base URL, method, and path are required to send a test request.", true);
      return;
    }

    const result = await runTestRequest(state.currentProjectId, {
      endpoint_id: payload.endpoint_id,
      base_url: payload.base_url,
      method: payload.method,
      path: payload.path,
      path_params: payload.path_params,
      query_params: payload.query_params,
      headers: payload.headers,
      body: payload.body,
    });
    renderResponse(result);
    renderTestHistory(await loadTestHistory(state.currentProjectId));
    setFeedback(`Request completed with status ${result.status_code}.`);
  } catch (error) {
    renderEmptyResponse("The request failed before a response could be rendered.");
    setFeedback(error.message || "Request failed.", true);
  }
}

async function handleSaveTestCase() {
  if (!state.currentProjectId) {
    setFeedback("Choose a project before saving a test case.", true);
    return;
  }

  try {
    const payload = collectTesterPayload();
    if (!payload.name || !payload.base_url || !payload.method || !payload.path) {
      setFeedback("Test case name, base URL, method, and path are required.", true);
      return;
    }

    await saveTestCase(state.currentProjectId, payload);
    renderTestCases(await loadTestCases(state.currentProjectId));
    setFeedback(`Saved test case "${payload.name}".`);
  } catch (error) {
    setFeedback(error.message || "Failed to save test case.", true);
  }
}

function handleTestCaseClick(event) {
  const button = event.target.closest(".test-case-button");
  if (!button) return;

  const testCase = state.testCases.find((item) => item.id === button.dataset.testCaseId);
  if (!testCase) return;

  loadTestCaseIntoTester(testCase);
  setFeedback(`Loaded test case "${testCase.name}".`);
}

function handleHistoryClick(event) {
  const button = event.target.closest(".test-case-button");
  if (!button) return;

  const historyItem = state.testHistory.find((item) => item.id === button.dataset.historyId);
  if (!historyItem) return;

  loadTestCaseIntoTester({
    name: `${historyItem.method} ${historyItem.path}`,
    base_url: historyItem.base_url,
    method: historyItem.method,
    path: historyItem.path,
    path_params: historyItem.path_params,
    query_params: historyItem.query_params,
    headers: historyItem.headers,
    body: historyItem.body,
  });
  renderResponse({
    request_method: historyItem.method,
    final_url: historyItem.final_url,
    request_headers: historyItem.headers,
    request_body: historyItem.body,
    status_code: historyItem.status_code,
    response_headers: {},
    response_body: historyItem.response_body,
  });
  setFeedback(`Loaded history item ${historyItem.method} ${historyItem.path}.`);
}

async function handleDiffSubmit(event) {
  event.preventDefault();

  if (!state.currentProjectId) {
    setFeedback("Choose a project before comparing specs.", true);
    return;
  }

  const fromSpecId = document.getElementById("from-spec-select").value;
  const toSpecId = document.getElementById("to-spec-select").value;
  if (!fromSpecId || !toSpecId) {
    setFeedback("Choose both spec versions before comparing.", true);
    return;
  }
  if (fromSpecId === toSpecId) {
    setFeedback("Choose two different spec versions for diff.", true);
    return;
  }

  try {
    const diff = await loadSpecDiff(state.currentProjectId, fromSpecId, toSpecId);
    renderDiff(diff);
    setFeedback("Spec diff loaded.");
  } catch (error) {
    renderEmptyDiff("Failed to load diff for the selected specs.");
    setFeedback(error.message || "Failed to compare specs.", true);
  }
}

async function handleExportCurl() {
  if (!state.currentProjectId) {
    setFeedback("Choose a project before exporting curl.", true);
    return;
  }

  try {
    const payload = collectTesterPayload();
    if (!payload.base_url || !payload.method || !payload.path) {
      setFeedback("Base URL, method, and path are required to export curl.", true);
      return;
    }

    const exported = await exportCurl(state.currentProjectId, {
      base_url: payload.base_url,
      method: payload.method,
      path: payload.path,
      path_params: payload.path_params,
      query_params: payload.query_params,
      headers: payload.headers,
      body: payload.body,
    });
    renderExport("Curl", { command: exported.command });
    setFeedback("Curl command generated.");
  } catch (error) {
    renderEmptyExport("Failed to generate curl output.");
    setFeedback(error.message || "Failed to export curl.", true);
  }
}

async function handleExportPostman() {
  if (!state.currentProjectId) {
    setFeedback("Choose a project before exporting Postman.", true);
    return;
  }

  const preferredSpecId =
    state.currentSpecId || document.getElementById("to-spec-select").value || state.specs[0]?.id || "";

  try {
    const exported = await exportPostman(state.currentProjectId, preferredSpecId);
    renderExport("Postman", exported.collection);
    setFeedback("Postman collection generated.");
  } catch (error) {
    renderEmptyExport("Failed to generate Postman collection.");
    setFeedback(error.message || "Failed to export Postman collection.", true);
  }
}

async function bootstrap() {
  try {
    const data = await loadOverview();
    document.getElementById("app-name").textContent = data.name;
    document.getElementById("goal").textContent = data.goal;

    renderList("mvp-list", data.mvp_scope);
    renderList("module-list", data.backend_modules);
    renderList("flow-list", data.architecture_flow);
    renderEmptyDetail();
    renderEmptyResponse();
    renderEmptyDiff();

    document.getElementById("project-form").addEventListener("submit", handleProjectSubmit);
    document.getElementById("spec-form").addEventListener("submit", handleSpecSubmit);
    document.getElementById("project-select").addEventListener("change", handleProjectChange);
    document.getElementById("active-spec-select").addEventListener("change", handleActiveSpecChange);
    document.getElementById("endpoint-list").addEventListener("click", handleEndpointClick);
    document.getElementById("environment-form").addEventListener("submit", handleEnvironmentSubmit);
    document.getElementById("tester-form").addEventListener("submit", handleTesterSubmit);
    document.getElementById("save-test-case").addEventListener("click", handleSaveTestCase);
    document.getElementById("test-case-list").addEventListener("click", handleTestCaseClick);
    document.getElementById("history-list").addEventListener("click", handleHistoryClick);
    document.getElementById("diff-form").addEventListener("submit", handleDiffSubmit);
    document.getElementById("export-curl").addEventListener("click", handleExportCurl);
    document.getElementById("export-postman").addEventListener("click", handleExportPostman);

    await refreshProjectsAndSelection();
  } catch (error) {
    document.getElementById("goal").textContent =
      "Failed to load backend data. Make sure the FastAPI server is running.";
    renderEmptyDetail("Workbench data is unavailable because the backend could not be reached.");
    renderEmptyResponse("Response viewer is unavailable because the backend could not be reached.");
    renderEmptyExport("Export tools are unavailable because the backend could not be reached.");
    setFeedback(error.message || "Failed to connect to backend.", true);
  }
}

bootstrap();
