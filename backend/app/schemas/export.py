from typing import Any

from pydantic import BaseModel


class CurlExportResponse(BaseModel):
    command: str


class PostmanExportResponse(BaseModel):
    collection: dict[str, Any]


class PostmanEnvironmentExportResponse(BaseModel):
    environment: dict[str, Any]
