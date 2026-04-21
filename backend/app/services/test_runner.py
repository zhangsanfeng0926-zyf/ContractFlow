from typing import Any
from urllib.parse import urljoin

import httpx

from app.schemas.tester import TestRequestPayload, TestResponsePayload
from app.services.environment_service import apply_variables, fill_path_template


async def execute_test_request(
    payload: TestRequestPayload,
    variables: dict[str, str],
) -> TestResponsePayload:
    method = payload.method.upper()
    base_url = str(apply_variables(payload.base_url.strip(), variables)).rstrip("/")

    substituted_path_params = {
        key: str(apply_variables(value, variables))
        for key, value in payload.path_params.items()
    }
    raw_path = str(apply_variables(payload.path, variables))
    resolved_path = fill_path_template(raw_path, substituted_path_params)

    final_url = urljoin(f"{base_url}/", resolved_path.lstrip("/"))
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

    request_kwargs: dict[str, Any] = {
        "params": query_params,
        "headers": headers,
        "timeout": payload.timeout_ms / 1000,
    }

    if body not in (None, "", {}):
        if isinstance(body, (dict, list)):
            request_kwargs["json"] = body
        else:
            request_kwargs["content"] = str(body)

    async with httpx.AsyncClient(follow_redirects=True) as client:
        response = await client.request(method, final_url, **request_kwargs)

    try:
        response_body: Any = response.json()
    except ValueError:
        response_body = response.text

    final_request_url = str(response.request.url)
    final_request_headers = dict(response.request.headers.items())
    request_body = body
    if request_kwargs.get("content") is not None:
        request_body = str(request_kwargs["content"])

    return TestResponsePayload(
        final_url=final_request_url,
        request_method=method,
        request_headers=final_request_headers,
        request_body=request_body,
        status_code=response.status_code,
        response_headers=dict(response.headers.items()),
        response_body=response_body,
    )
