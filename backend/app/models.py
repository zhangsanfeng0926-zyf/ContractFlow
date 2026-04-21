from datetime import datetime, UTC
from uuid import uuid4

from sqlalchemy import JSON, DateTime, ForeignKey, Index, Integer, String, Text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


def utc_now() -> datetime:
    return datetime.now(UTC)


class Base(DeclarativeBase):
    pass


class Project(Base):
    __tablename__ = "projects"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid4()))
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str | None] = mapped_column(Text(), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    specs: Mapped[list["ApiSpec"]] = relationship(
        back_populates="project",
        cascade="all, delete-orphan",
        order_by="desc(ApiSpec.uploaded_at)",
    )
    environments: Mapped[list["ProjectEnvironment"]] = relationship(
        back_populates="project",
        cascade="all, delete-orphan",
        order_by="ProjectEnvironment.updated_at.desc()",
    )
    test_cases: Mapped[list["TestCase"]] = relationship(
        back_populates="project",
        cascade="all, delete-orphan",
        order_by="desc(TestCase.updated_at)",
    )
    test_histories: Mapped[list["TestHistory"]] = relationship(
        back_populates="project",
        cascade="all, delete-orphan",
        order_by="desc(TestHistory.created_at)",
    )


class ApiSpec(Base):
    __tablename__ = "api_specs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid4()))
    project_id: Mapped[str] = mapped_column(ForeignKey("projects.id"), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    spec_version: Mapped[str] = mapped_column(String(32), nullable=False)
    spec_format: Mapped[str] = mapped_column(String(16), nullable=False)
    filename: Mapped[str] = mapped_column(String(255), nullable=False)
    source_path: Mapped[str] = mapped_column(Text(), nullable=False)
    endpoint_count: Mapped[int] = mapped_column(Integer(), nullable=False, default=0)
    parsed_snapshot: Mapped[list[dict]] = mapped_column(JSON, nullable=False, default=list)
    uploaded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    project: Mapped[Project] = relationship(back_populates="specs")


class ProjectEnvironment(Base):
    __tablename__ = "project_environments"
    __table_args__ = (
        Index("ux_project_environments_project_name", "project_id", "name", unique=True),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid4()))
    project_id: Mapped[str] = mapped_column(ForeignKey("projects.id"), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False, default="default")
    variables: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        onupdate=utc_now,
        nullable=False,
    )

    project: Mapped[Project] = relationship(back_populates="environments")


class TestCase(Base):
    __tablename__ = "test_cases"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid4()))
    project_id: Mapped[str] = mapped_column(ForeignKey("projects.id"), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    endpoint_id: Mapped[str | None] = mapped_column(String(255), nullable=True)
    environment_id: Mapped[str | None] = mapped_column(String(36), nullable=True, index=True)
    method: Mapped[str] = mapped_column(String(16), nullable=False)
    base_url: Mapped[str] = mapped_column(String(1000), nullable=False)
    path: Mapped[str] = mapped_column(String(1000), nullable=False)
    path_params: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    query_params: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    headers: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    body: Mapped[dict | list | str | int | float | bool | None] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        onupdate=utc_now,
        nullable=False,
    )

    project: Mapped[Project] = relationship(back_populates="test_cases")


class TestHistory(Base):
    __tablename__ = "test_histories"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid4()))
    project_id: Mapped[str] = mapped_column(ForeignKey("projects.id"), nullable=False, index=True)
    endpoint_id: Mapped[str | None] = mapped_column(String(255), nullable=True)
    environment_id: Mapped[str | None] = mapped_column(String(36), nullable=True, index=True)
    method: Mapped[str] = mapped_column(String(16), nullable=False)
    base_url: Mapped[str] = mapped_column(String(1000), nullable=False)
    path: Mapped[str] = mapped_column(String(1000), nullable=False)
    path_params: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    query_params: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    headers: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    body: Mapped[dict | list | str | int | float | bool | None] = mapped_column(JSON, nullable=True)
    request_headers_snapshot: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    request_body_snapshot: Mapped[dict | list | str | int | float | bool | None] = mapped_column(JSON, nullable=True)
    final_url: Mapped[str] = mapped_column(String(2000), nullable=False)
    status_code: Mapped[int] = mapped_column(Integer(), nullable=False)
    response_headers: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    response_body: Mapped[dict | list | str | int | float | bool | None] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    project: Mapped[Project] = relationship(back_populates="test_histories")
