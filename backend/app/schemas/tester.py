from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field


class TestRequestPayload(BaseModel):
    endpoint_id: str | None = None
    environment_id: str | None = None
    base_url: str = Field(min_length=1, max_length=1000)
    method: str = Field(min_length=1, max_length=16)
    path: str = Field(min_length=1, max_length=1000)
    path_params: dict[str, str] = Field(default_factory=dict)
    query_params: dict[str, str] = Field(default_factory=dict)
    headers: dict[str, str] = Field(default_factory=dict)
    body: Any = None
    timeout_ms: int = Field(default=15000, ge=1000, le=60000)


class TestResponsePayload(BaseModel):
    final_url: str
    request_method: str
    request_headers: dict[str, str]
    request_body: Any = None
    status_code: int
    response_headers: dict[str, str]
    response_body: Any = None


class TestCasePayload(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    endpoint_id: str | None = None
    environment_id: str | None = None
    base_url: str = Field(min_length=1, max_length=1000)
    method: str = Field(min_length=1, max_length=16)
    path: str = Field(min_length=1, max_length=1000)
    path_params: dict[str, str] = Field(default_factory=dict)
    query_params: dict[str, str] = Field(default_factory=dict)
    headers: dict[str, str] = Field(default_factory=dict)
    body: Any = None


class TestCaseResponse(TestCasePayload):
    id: str
    project_id: str
    created_at: datetime
    updated_at: datetime


class TestHistoryResponse(BaseModel):
    id: str
    project_id: str
    endpoint_id: str | None = None
    environment_id: str | None = None
    method: str
    base_url: str
    path: str
    path_params: dict[str, str]
    query_params: dict[str, str]
    headers: dict[str, str]
    body: Any = None
    request_headers_snapshot: dict[str, str] = Field(default_factory=dict)
    request_body_snapshot: Any = None
    final_url: str
    status_code: int
    response_headers: dict[str, str] = Field(default_factory=dict)
    response_body: Any = None
    created_at: datetime
