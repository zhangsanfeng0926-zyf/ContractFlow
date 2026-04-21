import re
from typing import Any


def match_endpoint_path(template_path: str, request_path: str) -> bool:
    normalized_template = template_path if template_path.startswith("/") else f"/{template_path}"
    normalized_request = request_path if request_path.startswith("/") else f"/{request_path}"
    pattern = re.sub(r"\{[^/{}]+\}", r"[^/]+", normalized_template)
    pattern = f"^{pattern}$"
    return re.match(pattern, normalized_request) is not None


def build_mock_response(endpoint: dict[str, Any]) -> tuple[int, Any]:
    responses = endpoint.get("responses") or []
    if not responses:
        return 200, {"message": "Mock response is not defined for this endpoint yet."}

    preferred_response = _pick_response(responses)
    status_code = _parse_status_code(preferred_response.get("status_code"))
    schema = preferred_response.get("schema")

    if not isinstance(schema, dict):
        return status_code, {"message": preferred_response.get("description") or "Mock response"}

    return status_code, generate_mock_value(schema)


def _pick_response(responses: list[dict[str, Any]]) -> dict[str, Any]:
    sorted_responses = sorted(
        responses,
        key=lambda item: (
            _response_priority(item.get("status_code")),
            str(item.get("status_code")),
        ),
    )
    return sorted_responses[0]


def _response_priority(status_code: Any) -> int:
    code = str(status_code)
    if code == "200":
        return 0
    if code.startswith("2") and len(code) == 3:
        return 1
    if code == "default":
        return 2
    return 3


def _parse_status_code(status_code: Any) -> int:
    code = str(status_code)
    if code.isdigit():
        return int(code)
    return 200


def generate_mock_value(schema: dict[str, Any]) -> Any:
    if "example" in schema:
        return schema["example"]

    if "default" in schema:
        return schema["default"]

    if "enum" in schema and schema["enum"]:
        return schema["enum"][0]

    if "oneOf" in schema and schema["oneOf"]:
        return generate_mock_value(schema["oneOf"][0])

    if "anyOf" in schema and schema["anyOf"]:
        return generate_mock_value(schema["anyOf"][0])

    if "allOf" in schema and schema["allOf"]:
        merged: dict[str, Any] = {"type": "object", "properties": {}}
        for item in schema["allOf"]:
            if isinstance(item, dict):
                item_type = item.get("type")
                if item_type and item_type != "object":
                    return generate_mock_value(item)
                merged["properties"].update(item.get("properties") or {})
        return generate_mock_value(merged)

    schema_type = schema.get("type")

    if schema_type == "string":
        fmt = schema.get("format")
        if fmt == "date-time":
            return "2026-01-01T00:00:00Z"
        if fmt == "date":
            return "2026-01-01"
        if fmt == "email":
            return "user@example.com"
        if fmt == "uuid":
            return "00000000-0000-0000-0000-000000000000"
        return schema.get("title") or "string"

    if schema_type == "integer":
        return 1

    if schema_type == "number":
        return 1.0

    if schema_type == "boolean":
        return True

    if schema_type == "array":
        items = schema.get("items")
        if isinstance(items, dict):
            return [generate_mock_value(items)]
        return []

    if schema_type == "object" or schema.get("properties"):
        properties = schema.get("properties") or {}
        result: dict[str, Any] = {}
        for key, value in properties.items():
            if isinstance(value, dict):
                result[key] = generate_mock_value(value)
        return result

    return {}
