import json
from typing import Any

from app.schemas.specs import SpecDiffItem, SpecDiffResponse


def build_spec_diff(
    project_id: str,
    from_spec_id: str,
    to_spec_id: str,
    from_endpoints: list[dict[str, Any]],
    to_endpoints: list[dict[str, Any]],
) -> SpecDiffResponse:
    previous_map = {_endpoint_key(item): item for item in from_endpoints}
    current_map = {_endpoint_key(item): item for item in to_endpoints}

    added: list[SpecDiffItem] = []
    removed: list[SpecDiffItem] = []
    changed: list[SpecDiffItem] = []

    for key, endpoint in current_map.items():
        if key not in previous_map:
            added.append(_build_item(endpoint, "added", "Endpoint was added in the newer spec."))
            continue

        previous = previous_map[key]
        differences = _describe_changes(previous, endpoint)
        if differences:
            changed.append(_build_item(endpoint, "changed", differences))

    for key, endpoint in previous_map.items():
        if key not in current_map:
            removed.append(_build_item(endpoint, "removed", "Endpoint was removed from the newer spec."))

    return SpecDiffResponse(
        project_id=project_id,
        from_spec_id=from_spec_id,
        to_spec_id=to_spec_id,
        added=sorted(added, key=lambda item: (item.path, item.method)),
        removed=sorted(removed, key=lambda item: (item.path, item.method)),
        changed=sorted(changed, key=lambda item: (item.path, item.method)),
    )


def _endpoint_key(endpoint: dict[str, Any]) -> str:
    return f"{endpoint.get('method', '').upper()}::{endpoint.get('path', '')}"


def _build_item(endpoint: dict[str, Any], change_type: str, details: str) -> SpecDiffItem:
    return SpecDiffItem(
        endpoint_id=str(endpoint.get("id", _endpoint_key(endpoint))),
        method=str(endpoint.get("method", "")),
        path=str(endpoint.get("path", "")),
        summary=str(endpoint.get("summary", "Untitled endpoint")),
        change_type=change_type,
        details=details,
    )


def _describe_changes(previous: dict[str, Any], current: dict[str, Any]) -> str:
    differences: list[str] = []

    if previous.get("summary") != current.get("summary"):
        differences.append("summary updated")

    if _json_signature(previous.get("parameters")) != _json_signature(current.get("parameters")):
        differences.append("parameters changed")

    if _json_signature(previous.get("request_body")) != _json_signature(current.get("request_body")):
        differences.append("request body changed")

    if _json_signature(previous.get("responses")) != _json_signature(current.get("responses")):
        differences.append("responses changed")

    return ", ".join(differences)


def _json_signature(value: Any) -> str:
    return json.dumps(value, sort_keys=True, ensure_ascii=True)
