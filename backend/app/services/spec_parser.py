import json
from collections.abc import Iterable
from dataclasses import dataclass
from typing import Any

import yaml


SUPPORTED_HTTP_METHODS = {
    "get",
    "post",
    "put",
    "patch",
    "delete",
    "options",
    "head",
}


@dataclass
class ParsedSpec:
    title: str
    spec_version: str
    spec_format: str
    endpoints: list[dict[str, Any]]


def parse_spec_document(content: bytes, filename: str) -> ParsedSpec:
    raw_text = content.decode("utf-8")
    document = _load_document(raw_text, filename)

    if not isinstance(document, dict):
        raise ValueError("Specification root must be a JSON or YAML object.")

    spec_format, spec_version = _detect_spec_version(document)
    title = document.get("info", {}).get("title") or filename
    endpoints = _extract_endpoints(document, spec_format)

    return ParsedSpec(
        title=title,
        spec_version=spec_version,
        spec_format=spec_format,
        endpoints=endpoints,
    )


def _load_document(raw_text: str, filename: str) -> dict[str, Any]:
    lowered_name = filename.lower()

    if lowered_name.endswith(".json"):
        return json.loads(raw_text)

    if lowered_name.endswith((".yaml", ".yml")):
        return yaml.safe_load(raw_text)

    try:
        return json.loads(raw_text)
    except json.JSONDecodeError:
        return yaml.safe_load(raw_text)


def _detect_spec_version(document: dict[str, Any]) -> tuple[str, str]:
    if document.get("openapi"):
        return "openapi", str(document["openapi"])

    if document.get("swagger"):
        return "swagger", str(document["swagger"])

    raise ValueError("Unsupported specification: missing openapi/swagger version field.")


def _extract_endpoints(document: dict[str, Any], spec_format: str) -> list[dict[str, Any]]:
    paths = document.get("paths") or {}
    endpoints: list[dict[str, Any]] = []

    for path, path_item in paths.items():
        if not isinstance(path_item, dict):
            continue

        path_parameters = _resolve_parameters(document, path_item.get("parameters", []))

        for method, operation in path_item.items():
            if method.lower() not in SUPPORTED_HTTP_METHODS or not isinstance(operation, dict):
                continue

            operation_parameters = _resolve_parameters(document, operation.get("parameters", []))
            merged_parameters = path_parameters + [
                parameter
                for parameter in operation_parameters
                if (parameter.get("name"), parameter.get("in")) not in {
                    (existing.get("name"), existing.get("in")) for existing in path_parameters
                }
            ]

            normalized_parameters = [
                {
                    "name": parameter.get("name", ""),
                    "location": parameter.get("in", "query"),
                    "required": bool(parameter.get("required", False)),
                    "schema_type": _extract_schema_type(_resolve_schema(document, parameter.get("schema"))),
                    "description": parameter.get("description"),
                }
                for parameter in merged_parameters
                if isinstance(parameter, dict)
            ]

            endpoint_id = f"{method.upper()}::{path}"
            endpoints.append(
                {
                    "id": endpoint_id,
                    "path": path,
                    "method": method.upper(),
                    "summary": operation.get("summary") or operation.get("operationId") or "Untitled endpoint",
                    "tag": _pick_primary_tag(operation.get("tags")),
                    "parameters": normalized_parameters,
                    "request_body": _build_request_body(document, operation, merged_parameters, spec_format),
                    "responses": _build_responses(document, operation),
                }
            )

    return endpoints


def _resolve_parameters(document: dict[str, Any], parameters: Iterable[Any]) -> list[dict[str, Any]]:
    resolved: list[dict[str, Any]] = []
    for parameter in parameters:
        if isinstance(parameter, dict):
            resolved_parameter = _resolve_schema(document, parameter)
            if isinstance(resolved_parameter, dict):
                resolved.append(resolved_parameter)
    return resolved


def _build_request_body(
    document: dict[str, Any],
    operation: dict[str, Any],
    parameters: list[dict[str, Any]],
    spec_format: str,
) -> dict[str, Any] | None:
    if spec_format == "openapi":
        request_body = _resolve_schema(document, operation.get("requestBody"))
        if not isinstance(request_body, dict):
            return None

        content = request_body.get("content") or {}
        content_type, body_spec = _select_content_entry(content)
        body_schema = _resolve_schema(document, (body_spec or {}).get("schema"))
        return {
            "content_type": content_type,
            "required": bool(request_body.get("required", False)),
            "schema": body_schema if isinstance(body_schema, dict) else None,
        }

    body_param = next(
        (parameter for parameter in parameters if parameter.get("in") == "body"),
        None,
    )
    if isinstance(body_param, dict):
        schema = _resolve_schema(document, body_param.get("schema"))
        return {
            "content_type": "application/json",
            "required": bool(body_param.get("required", False)),
            "schema": schema if isinstance(schema, dict) else None,
        }

    form_params = [parameter for parameter in parameters if parameter.get("in") == "formData"]
    if form_params:
        properties = {
            parameter.get("name", f"field_{index}"): {
                "type": parameter.get("type", "string"),
                "description": parameter.get("description"),
            }
            for index, parameter in enumerate(form_params)
        }
        return {
            "content_type": "multipart/form-data",
            "required": any(bool(parameter.get("required", False)) for parameter in form_params),
            "schema": {"type": "object", "properties": properties},
        }

    return None


def _build_responses(document: dict[str, Any], operation: dict[str, Any]) -> list[dict[str, Any]]:
    responses = operation.get("responses") or {}
    normalized: list[dict[str, Any]] = []

    for status_code, response in responses.items():
        response_data = _resolve_schema(document, response)
        if not isinstance(response_data, dict):
            continue

        content_type = None
        schema = None

        if response_data.get("content"):
            content_type, content_entry = _select_content_entry(response_data["content"])
            schema = _resolve_schema(document, (content_entry or {}).get("schema"))
        elif response_data.get("schema"):
            schema = _resolve_schema(document, response_data.get("schema"))

        normalized.append(
            {
                "status_code": str(status_code),
                "description": response_data.get("description"),
                "content_type": content_type or "application/json",
                "schema": schema if isinstance(schema, dict) else None,
            }
        )

    return normalized


def _select_content_entry(content: dict[str, Any]) -> tuple[str | None, dict[str, Any] | None]:
    if not isinstance(content, dict) or not content:
        return None, None

    if "application/json" in content:
        return "application/json", content["application/json"]

    content_type = next(iter(content))
    return content_type, content[content_type]


def _resolve_schema(document: dict[str, Any], value: Any) -> Any:
    if isinstance(value, list):
        return [_resolve_schema(document, item) for item in value]

    if not isinstance(value, dict):
        return value

    if "$ref" in value:
        pointer = value["$ref"]
        resolved = _resolve_ref(document, pointer)
        sibling_fields = {key: val for key, val in value.items() if key != "$ref"}
        if isinstance(resolved, dict) and sibling_fields:
            merged = dict(resolved)
            merged.update({key: _resolve_schema(document, val) for key, val in sibling_fields.items()})
            return merged
        return _resolve_schema(document, resolved)

    return {key: _resolve_schema(document, item) for key, item in value.items()}


def _resolve_ref(document: dict[str, Any], pointer: str) -> Any:
    if not pointer.startswith("#/"):
        raise ValueError(f"Unsupported reference pointer: {pointer}")

    current: Any = document
    for part in pointer[2:].split("/"):
        token = part.replace("~1", "/").replace("~0", "~")
        if not isinstance(current, dict) or token not in current:
            raise ValueError(f"Unable to resolve reference: {pointer}")
        current = current[token]

    return current


def _extract_schema_type(schema: Any) -> str | None:
    if not isinstance(schema, dict):
        return None

    if schema.get("type"):
        return str(schema["type"])

    if schema.get("properties"):
        return "object"

    if schema.get("items"):
        return "array"

    return None


def _pick_primary_tag(tags: Any) -> str:
    if isinstance(tags, list) and tags:
        return str(tags[0])
    return "general"
