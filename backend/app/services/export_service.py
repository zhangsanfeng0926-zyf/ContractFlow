import json
import shlex
from datetime import datetime, UTC
from typing import Any

from app.schemas.tester import TestRequestPayload
from app.services.environment_service import apply_variables, fill_path_template


def build_curl_command(payload: TestRequestPayload, variables: dict[str, str]) -> str:
    method = payload.method.upper()
    base_url = str(apply_variables(payload.base_url.strip(), variables)).rstrip("/")
    path_params = {key: str(apply_variables(value, variables)) for key, value in payload.path_params.items()}
    path = fill_path_template(str(apply_variables(payload.path, variables)), path_params)
    query_params = {
        key: str(apply_variables(value, variables))
        for key, value in payload.query_params.items()
        if str(value).strip()
    }
    headers = {
        key: str(apply_variables(value, variables))
        for key, value in payload.headers.items()
        if key.strip()
    }
    body = apply_variables(payload.body, variables)

    query_suffix = ""
    if query_params:
        query_suffix = "?" + "&".join(
            f"{_quote_url_part(str(key))}={_quote_url_part(str(value))}" for key, value in query_params.items()
        )

    url = f"{base_url}/{path.lstrip('/')}{query_suffix}"
    parts = ["curl", "-X", shlex.quote(method), shlex.quote(url)]

    for key, value in headers.items():
        parts.extend(["-H", shlex.quote(f"{key}: {value}")])

    if body not in (None, "", {}):
        if isinstance(body, (dict, list)):
            body_text = json.dumps(body, ensure_ascii=False)
        else:
            body_text = str(body)
        parts.extend(["--data-raw", shlex.quote(body_text)])

    return " ".join(parts)


def build_postman_collection(spec: dict[str, Any], collection_name: str, spec_version: str) -> dict[str, Any]:
    items = []
    endpoints = spec.get("parsed_snapshot") if "parsed_snapshot" in spec else spec

    for endpoint in endpoints:
        path = str(endpoint.get("path", ""))
        method = str(endpoint.get("method", "GET")).upper()
        summary = str(endpoint.get("summary", "Untitled endpoint"))
        headers = [
            {"key": item.get("name", ""), "value": "", "type": "text"}
            for item in endpoint.get("parameters", [])
            if item.get("location") == "header"
        ]
        query = [
            {"key": item.get("name", ""), "value": "", "description": item.get("description") or ""}
            for item in endpoint.get("parameters", [])
            if item.get("location") == "query"
        ]
        raw_body = None
        request_body = endpoint.get("request_body") or {}
        if request_body.get("schema"):
            raw_body = json.dumps(_build_body_example(request_body["schema"]), indent=2, ensure_ascii=False)

        items.append(
            {
                "name": summary,
                "request": {
                    "method": method,
                    "header": headers,
                    "url": {
                        "raw": f"{{{{base_url}}}}{path}",
                        "host": ["{{base_url}}"],
                        "path": [part for part in path.strip("/").split("/") if part],
                        "query": query,
                    },
                    **({"body": {"mode": "raw", "raw": raw_body, "options": {"raw": {"language": "json"}}}} if raw_body else {}),
                },
            }
        )

    return {
        "info": {
            "name": collection_name,
            "schema": "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
            "version": spec_version,
        },
        "item": items,
        "variable": [{"key": "base_url", "value": "http://localhost:8000"}],
    }


def build_postman_environment(environment_name: str, variables: dict[str, str]) -> dict[str, Any]:
    values = [
        {"key": str(key), "value": str(value), "type": "text", "enabled": True}
        for key, value in sorted(variables.items())
    ]
    return {
        "name": environment_name,
        "values": values,
        "_postman_variable_scope": "environment",
        "_postman_exported_at": datetime.now(UTC).isoformat(),
        "_postman_exported_using": "ContractFlow",
    }


def _build_body_example(schema: dict[str, Any]) -> Any:
    if "example" in schema:
        return schema["example"]
    if schema.get("type") == "string":
        return "string"
    if schema.get("type") == "integer":
        return 1
    if schema.get("type") == "number":
        return 1
    if schema.get("type") == "boolean":
        return True
    if schema.get("type") == "array":
        return [_build_body_example(schema.get("items") or {})]

    properties = schema.get("properties") or {}
    return {key: _build_body_example(value) for key, value in properties.items() if isinstance(value, dict)}


def _quote_url_part(value: str) -> str:
    return value.replace(" ", "%20")
