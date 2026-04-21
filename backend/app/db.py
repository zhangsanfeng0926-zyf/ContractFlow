from collections.abc import Generator

from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import settings
from app.models import Base

database_url = f"sqlite:///{settings.storage_dir / 'contractflow.db'}"

engine = create_engine(database_url, connect_args={"check_same_thread": False})
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)


def create_db_and_tables() -> None:
    settings.storage_dir.mkdir(parents=True, exist_ok=True)
    (settings.storage_dir / "uploads").mkdir(parents=True, exist_ok=True)
    Base.metadata.create_all(engine)
    migrate_db()


def migrate_db() -> None:
    inspector = inspect(engine)
    table_names = inspector.get_table_names()

    with engine.begin() as connection:
        if "project_environments" in table_names:
            indexes = {item["name"]: item for item in inspector.get_indexes("project_environments")}
            legacy_project_index = indexes.get("ix_project_environments_project_id")
            if legacy_project_index and legacy_project_index.get("unique"):
                connection.execute(text("DROP INDEX IF EXISTS ix_project_environments_project_id"))

            connection.execute(
                text(
                    "CREATE UNIQUE INDEX IF NOT EXISTS ux_project_environments_project_name "
                    "ON project_environments (project_id, name)"
                )
            )

        if "test_cases" in table_names:
            columns = {column["name"] for column in inspector.get_columns("test_cases")}
            if "environment_id" not in columns:
                connection.execute(text("ALTER TABLE test_cases ADD COLUMN environment_id VARCHAR(36)"))
                connection.execute(
                    text(
                        "CREATE INDEX IF NOT EXISTS ix_test_cases_environment_id "
                        "ON test_cases (environment_id)"
                    )
                )

        if "test_histories" in table_names:
            columns = {column["name"] for column in inspector.get_columns("test_histories")}
            if "environment_id" not in columns:
                connection.execute(text("ALTER TABLE test_histories ADD COLUMN environment_id VARCHAR(36)"))
                connection.execute(
                    text(
                        "CREATE INDEX IF NOT EXISTS ix_test_histories_environment_id "
                        "ON test_histories (environment_id)"
                    )
                )
            if "request_headers_snapshot" not in columns:
                connection.execute(
                    text("ALTER TABLE test_histories ADD COLUMN request_headers_snapshot JSON")
                )
            if "request_body_snapshot" not in columns:
                connection.execute(
                    text("ALTER TABLE test_histories ADD COLUMN request_body_snapshot JSON")
                )
            if "response_headers" not in columns:
                connection.execute(text("ALTER TABLE test_histories ADD COLUMN response_headers JSON"))


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
