from pathlib import Path
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, status
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.api.routes import router as api_router
from app.core.config import settings
from app.db import create_db_and_tables


@asynccontextmanager
async def lifespan(_: FastAPI):
    create_db_and_tables()
    yield


app = FastAPI(title=settings.app_name, version=settings.app_version, lifespan=lifespan)

static_dir = Path(__file__).resolve().parent / "static"
index_file = static_dir / "index.html"
frontend_dist_dir = settings.project_root / "frontend" / "dist"
frontend_assets_dir = frontend_dist_dir / "assets"

app.mount("/static", StaticFiles(directory=static_dir), name="static")
if frontend_assets_dir.exists():
    app.mount("/assets", StaticFiles(directory=frontend_assets_dir), name="frontend-assets")
app.include_router(api_router, prefix="/api")


@app.get("/", include_in_schema=False)
def root() -> FileResponse:
    if (frontend_dist_dir / "index.html").exists():
        return FileResponse(frontend_dist_dir / "index.html")
    return FileResponse(index_file)


@app.get("/favicon.svg", include_in_schema=False)
def favicon() -> FileResponse:
    dist_favicon = frontend_dist_dir / "favicon.svg"
    if dist_favicon.exists():
        return FileResponse(dist_favicon)
    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)


@app.get("/icons.svg", include_in_schema=False)
def icons() -> FileResponse:
    dist_icons = frontend_dist_dir / "icons.svg"
    if dist_icons.exists():
        return FileResponse(dist_icons)
    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
