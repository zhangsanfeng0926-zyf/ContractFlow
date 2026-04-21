from datetime import datetime

from pydantic import BaseModel, Field


class EnvironmentPayload(BaseModel):
    name: str = Field(default="default", min_length=1, max_length=120)
    variables: dict[str, str] = Field(default_factory=dict)


class EnvironmentResponse(BaseModel):
    id: str
    project_id: str
    name: str
    variables: dict[str, str]
    updated_at: datetime | None = None
