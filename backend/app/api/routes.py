from pathlib import Path
from uuid import uuid4

import httpx
from fastapi import APIRouter, Depends, File, HTTPException, Query, Request, UploadFile, status
from fastapi.responses import JSONResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import ApiSpec, Project, ProjectEnvironment, TestCase, TestHistory
from app.schemas.export import (
    CurlExportResponse,
    PostmanEnvironmentExportResponse,
    PostmanExportResponse,
)
from app.schemas.environment import EnvironmentPayload, EnvironmentResponse
from app.schemas.overview import HealthResponse, OverviewResponse
from app.schemas.project import ProjectCreateRequest, ProjectSummary
from app.schemas.specs import (
    EndpointSummary,
    ProjectEndpointListResponse,
    SpecDiffResponse,
    SpecImportResponse,
    SpecSummary,
)
from app.schemas.tester import (
    TestCasePayload,
    TestCaseResponse,
    TestHistoryResponse,
    TestRequestPayload,
    TestResponsePayload,
)
from app.services.mock_service import build_mock_response, match_endpoint_path
from app.services.overview import build_overview_payload
from app.services.export_service import (
    build_curl_command,
    build_postman_collection,
    build_postman_environment,
)
from app.services.spec_diff import build_spec_diff
from app.services.spec_parser import parse_spec_document
from app.services.test_runner import execute_test_request
from app.core.config import settings

router = APIRouter()


@router.get("/health", response_model=HealthResponse)
def health_check() -> HealthResponse:
    return HealthResponse(status="ok")


@router.get("/overview", response_model=OverviewResponse)
def overview() -> OverviewResponse:
    return build_overview_payload()


@router.get("/projects", response_model=list[ProjectSummary])
def list_projects(db: Session = Depends(get_db)) -> list[ProjectSummary]:
    projects = db.scalars(select(Project).order_by(Project.created_at.desc())).all()
    return [_serialize_project(project) for project in projects]


@router.post("/projects", response_model=ProjectSummary, status_code=status.HTTP_201_CREATED)
def create_project(payload: ProjectCreateRequest, db: Session = Depends(get_db)) -> ProjectSummary:
    project = Project(name=payload.name.strip(), description=payload.description)
    db.add(project)
    db.commit()
    db.refresh(project)
    return _serialize_project(project)


@router.post("/projects/{project_id}/specs/import", response_model=SpecImportResponse)
async def import_spec(
    project_id: str,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
) -> SpecImportResponse:
    project = db.get(Project, project_id)
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    file_bytes = await file.read()
    if not file_bytes:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file is empty.")

    try:
        parsed_spec = parse_spec_document(file_bytes, file.filename or "spec")
    except (UnicodeDecodeError, ValueError) as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    source_path = _persist_uploaded_file(project_id, file.filename or "spec", file_bytes)
    spec = ApiSpec(
        project_id=project_id,
        title=parsed_spec.title,
        spec_version=parsed_spec.spec_version,
        spec_format=parsed_spec.spec_format,
        filename=file.filename or "spec",
        source_path=str(source_path),
        endpoint_count=len(parsed_spec.endpoints),
        parsed_snapshot=parsed_spec.endpoints,
    )
    db.add(spec)
    db.commit()
    db.refresh(spec)

    return SpecImportResponse(
        project_id=project_id,
        spec_id=spec.id,
        title=spec.title,
        spec_version=spec.spec_version,
        spec_format=spec.spec_format,
        endpoint_count=spec.endpoint_count,
        uploaded_at=spec.uploaded_at,
        endpoints=[EndpointSummary.model_validate(endpoint) for endpoint in parsed_spec.endpoints],
    )


@router.get("/projects/{project_id}/specs", response_model=list[SpecSummary])
def list_project_specs(project_id: str, db: Session = Depends(get_db)) -> list[SpecSummary]:
    project = db.get(Project, project_id)
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    specs = db.scalars(
        select(ApiSpec).where(ApiSpec.project_id == project_id).order_by(ApiSpec.uploaded_at.desc())
    ).all()
    return [_serialize_spec(spec) for spec in specs]


@router.get("/projects/{project_id}/endpoints", response_model=ProjectEndpointListResponse)
def list_project_endpoints(
    project_id: str,
    spec_id: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> ProjectEndpointListResponse:
    project = db.get(Project, project_id)
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    spec = _get_spec(db, project_id, spec_id) if spec_id else _get_latest_spec(db, project_id)
    if spec is None:
        return ProjectEndpointListResponse(project_id=project_id, endpoints=[])

    return ProjectEndpointListResponse(
        project_id=project_id,
        spec_id=spec.id,
        title=spec.title,
        spec_version=spec.spec_version,
        endpoint_count=spec.endpoint_count,
        endpoints=[EndpointSummary.model_validate(endpoint) for endpoint in spec.parsed_snapshot],
    )


@router.get("/projects/{project_id}/spec-diff", response_model=SpecDiffResponse)
def get_spec_diff(
    project_id: str,
    from_spec_id: str = Query(...),
    to_spec_id: str = Query(...),
    db: Session = Depends(get_db),
) -> SpecDiffResponse:
    project = db.get(Project, project_id)
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    from_spec = _get_spec(db, project_id, from_spec_id)
    to_spec = _get_spec(db, project_id, to_spec_id)
    if from_spec is None or to_spec is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="One or more spec versions were not found.")

    return build_spec_diff(
        project_id=project_id,
        from_spec_id=from_spec.id,
        to_spec_id=to_spec.id,
        from_endpoints=from_spec.parsed_snapshot,
        to_endpoints=to_spec.parsed_snapshot,
    )


@router.get("/projects/{project_id}/endpoints/{endpoint_id:path}", response_model=EndpointSummary)
def get_endpoint_detail(
    project_id: str,
    endpoint_id: str,
    spec_id: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> EndpointSummary:
    project = db.get(Project, project_id)
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    spec = _get_spec(db, project_id, spec_id) if spec_id else _get_latest_spec(db, project_id)
    if spec is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No imported specification found.")

    endpoint = next((item for item in spec.parsed_snapshot if item.get("id") == endpoint_id), None)
    if endpoint is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Endpoint not found.")

    return EndpointSummary.model_validate(endpoint)


@router.get("/projects/{project_id}/environments", response_model=list[EnvironmentResponse])
def list_project_environments(project_id: str, db: Session = Depends(get_db)) -> list[EnvironmentResponse]:
    project = db.get(Project, project_id)
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    environments = _list_or_create_environments(db, project_id)
    return [_serialize_environment(environment) for environment in environments]


@router.post("/projects/{project_id}/environments", response_model=EnvironmentResponse, status_code=status.HTTP_201_CREATED)
def create_project_environment(
    project_id: str,
    payload: EnvironmentPayload,
    db: Session = Depends(get_db),
) -> EnvironmentResponse:
    project = db.get(Project, project_id)
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    normalized_name = payload.name.strip() or "default"
    existing = db.scalars(
        select(ProjectEnvironment)
        .where(ProjectEnvironment.project_id == project_id)
        .where(ProjectEnvironment.name == normalized_name)
        .limit(1)
    ).first()
    if existing is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Environment name already exists.")

    environment = ProjectEnvironment(
        project_id=project_id,
        name=normalized_name,
        variables=_serialize_environment_variables(payload.variables),
    )
    db.add(environment)
    db.commit()
    db.refresh(environment)

    return _serialize_environment(environment)


@router.put("/projects/{project_id}/environments/{environment_id}", response_model=EnvironmentResponse)
def update_project_environment(
    project_id: str,
    environment_id: str,
    payload: EnvironmentPayload,
    db: Session = Depends(get_db),
) -> EnvironmentResponse:
    project = db.get(Project, project_id)
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    environment = _get_environment_by_id(db, project_id, environment_id)
    if environment is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Environment not found.")

    normalized_name = payload.name.strip() or "default"
    duplicate = db.scalars(
        select(ProjectEnvironment)
        .where(ProjectEnvironment.project_id == project_id)
        .where(ProjectEnvironment.name == normalized_name)
        .where(ProjectEnvironment.id != environment_id)
        .limit(1)
    ).first()
    if duplicate is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Environment name already exists.")

    environment.name = normalized_name
    environment.variables = _serialize_environment_variables(payload.variables)

    db.add(environment)
    db.commit()
    db.refresh(environment)

    return _serialize_environment(environment)


@router.get("/projects/{project_id}/environment", response_model=EnvironmentResponse)
def get_project_environment(project_id: str, db: Session = Depends(get_db)) -> EnvironmentResponse:
    project = db.get(Project, project_id)
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    environment = _get_or_create_default_environment(db, project_id)
    return _serialize_environment(environment)


@router.put("/projects/{project_id}/environment", response_model=EnvironmentResponse)
def update_default_project_environment(
    project_id: str,
    payload: EnvironmentPayload,
    db: Session = Depends(get_db),
) -> EnvironmentResponse:
    project = db.get(Project, project_id)
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    environment = _get_or_create_default_environment(db, project_id)
    normalized_name = payload.name.strip() or environment.name or "default"

    duplicate = db.scalars(
        select(ProjectEnvironment)
        .where(ProjectEnvironment.project_id == project_id)
        .where(ProjectEnvironment.name == normalized_name)
        .where(ProjectEnvironment.id != environment.id)
        .limit(1)
    ).first()
    if duplicate is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Environment name already exists.")

    environment.name = normalized_name
    environment.variables = _serialize_environment_variables(payload.variables)

    db.add(environment)
    db.commit()
    db.refresh(environment)

    return _serialize_environment(environment)


@router.post("/projects/{project_id}/test-request", response_model=TestResponsePayload)
async def test_request(
    project_id: str,
    payload: TestRequestPayload,
    db: Session = Depends(get_db),
) -> TestResponsePayload:
    project = db.get(Project, project_id)
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    environment = _resolve_environment(db, project_id, payload.environment_id)

    try:
        result = await execute_test_request(
            payload=payload,
            variables=_serialize_environment_variables(environment.variables),
        )
        history = TestHistory(
            project_id=project_id,
            endpoint_id=payload.endpoint_id,
            environment_id=environment.id,
            method=payload.method.upper(),
            base_url=payload.base_url,
            path=payload.path,
            path_params={str(key): str(value) for key, value in payload.path_params.items()},
            query_params={str(key): str(value) for key, value in payload.query_params.items()},
            headers={str(key): str(value) for key, value in payload.headers.items()},
            body=payload.body,
            request_headers_snapshot={str(key): str(value) for key, value in result.request_headers.items()},
            request_body_snapshot=result.request_body,
            final_url=result.final_url,
            status_code=result.status_code,
            response_headers={str(key): str(value) for key, value in result.response_headers.items()},
            response_body=result.response_body,
        )
        db.add(history)
        db.commit()
        return result
    except httpx.TimeoutException as exc:
        raise HTTPException(status_code=status.HTTP_504_GATEWAY_TIMEOUT, detail="Test request timed out.") from exc
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc


@router.get("/projects/{project_id}/test-history", response_model=list[TestHistoryResponse])
def list_test_history(project_id: str, db: Session = Depends(get_db)) -> list[TestHistoryResponse]:
    project = db.get(Project, project_id)
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    history_items = db.scalars(
        select(TestHistory).where(TestHistory.project_id == project_id).order_by(TestHistory.created_at.desc())
    ).all()
    return [_serialize_test_history(item) for item in history_items]


@router.get("/projects/{project_id}/test-cases", response_model=list[TestCaseResponse])
def list_test_cases(project_id: str, db: Session = Depends(get_db)) -> list[TestCaseResponse]:
    project = db.get(Project, project_id)
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    test_cases = db.scalars(
        select(TestCase).where(TestCase.project_id == project_id).order_by(TestCase.updated_at.desc())
    ).all()
    return [_serialize_test_case(test_case) for test_case in test_cases]


@router.post("/projects/{project_id}/test-cases", response_model=TestCaseResponse, status_code=status.HTTP_201_CREATED)
def save_test_case(
    project_id: str,
    payload: TestCasePayload,
    db: Session = Depends(get_db),
) -> TestCaseResponse:
    project = db.get(Project, project_id)
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    existing = db.scalars(
        select(TestCase)
        .where(TestCase.project_id == project_id)
        .where(TestCase.name == payload.name.strip())
        .limit(1)
    ).first()

    if existing is None:
        if payload.environment_id:
            _resolve_environment(db, project_id, payload.environment_id)
        test_case = TestCase(
            project_id=project_id,
            name=payload.name.strip(),
            environment_id=payload.environment_id,
            method=payload.method.upper(),
            base_url=payload.base_url,
            path=payload.path,
        )
        db.add(test_case)
    else:
        if payload.environment_id:
            _resolve_environment(db, project_id, payload.environment_id)
        test_case = existing

    test_case.name = payload.name.strip()
    test_case.endpoint_id = payload.endpoint_id
    test_case.environment_id = payload.environment_id
    test_case.method = payload.method.upper()
    test_case.base_url = payload.base_url
    test_case.path = payload.path
    test_case.path_params = {str(key): str(value) for key, value in payload.path_params.items()}
    test_case.query_params = {str(key): str(value) for key, value in payload.query_params.items()}
    test_case.headers = {str(key): str(value) for key, value in payload.headers.items()}
    test_case.body = payload.body

    db.add(test_case)
    db.commit()
    db.refresh(test_case)

    return _serialize_test_case(test_case)


@router.post("/projects/{project_id}/export/curl", response_model=CurlExportResponse)
def export_curl(
    project_id: str,
    payload: TestRequestPayload,
    db: Session = Depends(get_db),
) -> CurlExportResponse:
    project = db.get(Project, project_id)
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    environment = _resolve_environment(db, project_id, payload.environment_id)
    command = build_curl_command(payload, _serialize_environment_variables(environment.variables))
    return CurlExportResponse(command=command)


@router.get("/projects/{project_id}/export/postman", response_model=PostmanExportResponse)
def export_postman(
    project_id: str,
    spec_id: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> PostmanExportResponse:
    project = db.get(Project, project_id)
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    spec = _get_spec(db, project_id, spec_id) if spec_id else _get_latest_spec(db, project_id)
    if spec is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No imported specification found.")

    collection = build_postman_collection(spec.parsed_snapshot, spec.title, spec.spec_version)
    return PostmanExportResponse(collection=collection)


@router.get(
    "/projects/{project_id}/export/postman-environment",
    response_model=PostmanEnvironmentExportResponse,
)
def export_postman_environment(
    project_id: str,
    environment_id: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> PostmanEnvironmentExportResponse:
    project = db.get(Project, project_id)
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    environment = _resolve_environment(db, project_id, environment_id)
    exported = build_postman_environment(
        environment.name,
        _serialize_environment_variables(environment.variables),
    )
    return PostmanEnvironmentExportResponse(environment=exported)


@router.api_route(
    "/mock/{project_id}/{mock_path:path}",
    methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"],
)
def mock_endpoint(project_id: str, mock_path: str, request: Request, db: Session = Depends(get_db)) -> JSONResponse:
    project = db.get(Project, project_id)
    if project is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found.")

    spec = _get_latest_spec(db, project_id)
    if spec is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No imported specification found.")

    request_path = f"/{mock_path}" if mock_path else "/"
    endpoint = next(
        (
            item
            for item in spec.parsed_snapshot
            if item.get("method") == request.method.upper()
            and match_endpoint_path(str(item.get("path", "")), request_path)
        ),
        None,
    )

    if endpoint is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Mock endpoint not found.")

    status_code, payload = build_mock_response(endpoint)
    return JSONResponse(status_code=status_code, content=payload)


def _serialize_project(project: Project) -> ProjectSummary:
    latest_spec = project.specs[0] if project.specs else None
    return ProjectSummary(
        id=project.id,
        name=project.name,
        description=project.description,
        created_at=project.created_at,
        latest_spec_title=latest_spec.title if latest_spec else None,
        latest_spec_version=latest_spec.spec_version if latest_spec else None,
        latest_endpoint_count=latest_spec.endpoint_count if latest_spec else None,
    )


def _get_latest_spec(db: Session, project_id: str) -> ApiSpec | None:
    query = (
        select(ApiSpec)
        .where(ApiSpec.project_id == project_id)
        .order_by(ApiSpec.uploaded_at.desc())
        .limit(1)
    )
    return db.scalars(query).first()


def _get_spec(db: Session, project_id: str, spec_id: str) -> ApiSpec | None:
    query = (
        select(ApiSpec)
        .where(ApiSpec.project_id == project_id)
        .where(ApiSpec.id == spec_id)
        .limit(1)
    )
    return db.scalars(query).first()


def _list_or_create_environments(db: Session, project_id: str) -> list[ProjectEnvironment]:
    environments = db.scalars(
        select(ProjectEnvironment)
        .where(ProjectEnvironment.project_id == project_id)
        .order_by(ProjectEnvironment.updated_at.desc())
    ).all()
    if environments:
        return environments

    environment = ProjectEnvironment(project_id=project_id, name="default", variables={})
    db.add(environment)
    db.commit()
    db.refresh(environment)
    return [environment]


def _get_or_create_default_environment(db: Session, project_id: str) -> ProjectEnvironment:
    environments = _list_or_create_environments(db, project_id)
    default_environment = next((item for item in environments if item.name == "default"), None)
    return default_environment or environments[0]


def _get_environment_by_id(db: Session, project_id: str, environment_id: str) -> ProjectEnvironment | None:
    return db.scalars(
        select(ProjectEnvironment)
        .where(ProjectEnvironment.project_id == project_id)
        .where(ProjectEnvironment.id == environment_id)
        .limit(1)
    ).first()


def _resolve_environment(db: Session, project_id: str, environment_id: str | None) -> ProjectEnvironment:
    if environment_id:
        environment = _get_environment_by_id(db, project_id, environment_id)
        if environment is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Environment not found.")
        return environment

    return _get_or_create_default_environment(db, project_id)


def _serialize_environment_variables(variables: object) -> dict[str, str]:
    if not isinstance(variables, dict):
        return {}
    return {str(key): str(value) for key, value in variables.items()}


def _serialize_environment(environment: ProjectEnvironment) -> EnvironmentResponse:
    return EnvironmentResponse(
        id=environment.id,
        project_id=environment.project_id,
        name=environment.name,
        variables=_serialize_environment_variables(environment.variables),
        updated_at=environment.updated_at,
    )


def _serialize_test_case(test_case: TestCase) -> TestCaseResponse:
    return TestCaseResponse(
        id=test_case.id,
        project_id=test_case.project_id,
        name=test_case.name,
        endpoint_id=test_case.endpoint_id,
        environment_id=test_case.environment_id,
        base_url=test_case.base_url,
        method=test_case.method,
        path=test_case.path,
        path_params=_serialize_environment_variables(test_case.path_params),
        query_params=_serialize_environment_variables(test_case.query_params),
        headers=_serialize_environment_variables(test_case.headers),
        body=test_case.body,
        created_at=test_case.created_at,
        updated_at=test_case.updated_at,
    )


def _serialize_spec(spec: ApiSpec) -> SpecSummary:
    return SpecSummary(
        id=spec.id,
        title=spec.title,
        spec_version=spec.spec_version,
        spec_format=spec.spec_format,
        filename=spec.filename,
        endpoint_count=spec.endpoint_count,
        uploaded_at=spec.uploaded_at,
    )


def _serialize_test_history(test_history: TestHistory) -> TestHistoryResponse:
    return TestHistoryResponse(
        id=test_history.id,
        project_id=test_history.project_id,
        endpoint_id=test_history.endpoint_id,
        environment_id=test_history.environment_id,
        method=test_history.method,
        base_url=test_history.base_url,
        path=test_history.path,
        path_params=_serialize_environment_variables(test_history.path_params),
        query_params=_serialize_environment_variables(test_history.query_params),
        headers=_serialize_environment_variables(test_history.headers),
        body=test_history.body,
        request_headers_snapshot=_serialize_environment_variables(test_history.request_headers_snapshot),
        request_body_snapshot=test_history.request_body_snapshot,
        final_url=test_history.final_url,
        status_code=test_history.status_code,
        response_headers=_serialize_environment_variables(test_history.response_headers),
        response_body=test_history.response_body,
        created_at=test_history.created_at,
    )


def _persist_uploaded_file(project_id: str, filename: str, content: bytes) -> Path:
    upload_dir = settings.storage_dir / "uploads" / project_id
    upload_dir.mkdir(parents=True, exist_ok=True)

    unique_name = f"{uuid4().hex[:8]}_{filename}"
    destination = upload_dir / unique_name
    destination.write_bytes(content)
    return destination
