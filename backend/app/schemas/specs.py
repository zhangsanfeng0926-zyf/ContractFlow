from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class ParameterSummary(BaseModel):
    name: str
    location: str
    required: bool
    schema_type: str | None = None
    description: str | None = None


class RequestBodySummary(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    content_type: str | None = None
    required: bool = False
    schema_data: dict[str, Any] | None = Field(default=None, alias="schema")


class ResponseSummary(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    status_code: str
    description: str | None = None
    content_type: str | None = None
    schema_data: dict[str, Any] | None = Field(default=None, alias="schema")


class EndpointSummary(BaseModel):
    id: str
    path: str
    method: str
    summary: str
    tag: str
    parameters: list[ParameterSummary]
    request_body: RequestBodySummary | None = None
    responses: list[ResponseSummary]


class SpecImportResponse(BaseModel):
    project_id: str
    spec_id: str
    title: str
    spec_version: str
    spec_format: str
    endpoint_count: int
    uploaded_at: datetime
    endpoints: list[EndpointSummary]


class ProjectEndpointListResponse(BaseModel):
    project_id: str
    spec_id: str | None = None
    title: str | None = None
    spec_version: str | None = None
    endpoint_count: int = 0
    endpoints: list[EndpointSummary]


class SpecSummary(BaseModel):
    id: str
    title: str
    spec_version: str
    spec_format: str
    filename: str
    endpoint_count: int
    uploaded_at: datetime


class SpecDiffItem(BaseModel):
    endpoint_id: str
    method: str
    path: str
    summary: str
    change_type: str
    details: str


class SpecDiffResponse(BaseModel):
    project_id: str
    from_spec_id: str
    to_spec_id: str
    added: list[SpecDiffItem]
    removed: list[SpecDiffItem]
    changed: list[SpecDiffItem]
