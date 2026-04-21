from typing import List

from pydantic import BaseModel


class HealthResponse(BaseModel):
    status: str


class HighlightItem(BaseModel):
    title: str
    description: str


class OverviewResponse(BaseModel):
    name: str
    slogan: str
    goal: str
    mvp_scope: List[HighlightItem]
    backend_modules: List[HighlightItem]
    architecture_flow: List[HighlightItem]
