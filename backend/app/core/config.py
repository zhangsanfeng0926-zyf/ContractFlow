from pathlib import Path

from pydantic import BaseModel


def detect_project_root() -> Path:
    current_file = Path(__file__).resolve()
    candidates = []

    try:
        candidates.append(current_file.parents[3])
    except IndexError:
        pass

    try:
        candidates.append(current_file.parents[2])
    except IndexError:
        pass

    for candidate in candidates:
        if (candidate / "backend").exists() or (candidate / "frontend").exists():
            return candidate
        if (candidate / "app").exists() and (candidate / "storage").exists():
            return candidate

    return current_file.parents[2]


class Settings(BaseModel):
    app_name: str = "ContractFlow"
    app_version: str = "0.1.0"
    project_root: Path = detect_project_root()
    storage_dir: Path = detect_project_root() / "storage"


settings = Settings()
