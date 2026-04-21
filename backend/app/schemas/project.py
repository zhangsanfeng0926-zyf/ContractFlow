from datetime import datetime

from pydantic import BaseModel, Field


class ProjectCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=1000)


class ProjectSummary(BaseModel):
    id: str
    name: str
    description: str | None
    created_at: datetime
    latest_spec_title: str | None = None
    latest_spec_version: str | None = None
    latest_endpoint_count: int | None = None
