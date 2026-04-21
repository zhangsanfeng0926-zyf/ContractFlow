from __future__ import annotations

import json
import sys
import threading
from dataclasses import dataclass
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from socket import socket
from typing import Any
from urllib.parse import parse_qs, urlparse

PROJECT_ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = PROJECT_ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from fastapi.testclient import TestClient

from app.main import app


@dataclass
class CheckResult:
    name: str
    passed: bool
    details: str


class EchoHandler(BaseHTTPRequestHandler):
    def do_GET(self) -> None:  # noqa: N802
        parsed = urlparse(self.path)
        payload = {
            "method": "GET",
            "path": parsed.path,
            "query": {key: values[0] for key, values in parse_qs(parsed.query).items()},
            "trace_id": self.headers.get("X-Trace-Id", ""),
        }
        body = json.dumps(payload).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, format: str, *args: Any) -> None:  # noqa: A003
        return


def get_free_port() -> int:
    with socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def start_echo_server() -> tuple[ThreadingHTTPServer, threading.Thread, str]:
    port = get_free_port()
    server = ThreadingHTTPServer(("127.0.0.1", port), EchoHandler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    return server, thread, f"http://127.0.0.1:{port}"


def read_sample(name: str) -> bytes:
    return (PROJECT_ROOT / "test-assets" / "samples" / name).read_bytes()


def assert_ok(condition: bool, message: str) -> None:
    if not condition:
        raise AssertionError(message)


def run() -> list[CheckResult]:
    results: list[CheckResult] = []
    echo_server, echo_thread, echo_base_url = start_echo_server()

    try:
        with TestClient(app) as client:
            health = client.get("/api/health")
            assert_ok(health.status_code == 200, "Health endpoint did not return 200.")
            results.append(CheckResult("health", True, "GET /api/health -> 200"))

            project = client.post(
                "/api/projects",
                json={"name": "ContractFlow Smoke", "description": "release verification"},
            )
            assert_ok(project.status_code == 201, "Project creation failed.")
            project_id = project.json()["id"]
            results.append(CheckResult("project", True, f"Created project {project_id}"))

            imported_v1 = client.post(
                f"/api/projects/{project_id}/specs/import",
                files={"file": ("user-service-v1.yaml", read_sample("user-service-v1.yaml"), "application/x-yaml")},
            )
            assert_ok(imported_v1.status_code == 200, "V1 spec import failed.")
            v1_payload = imported_v1.json()
            endpoint_id = v1_payload["endpoints"][0]["id"]
            results.append(
                CheckResult(
                    "import_v1",
                    True,
                    f"Imported {v1_payload['title']} with {v1_payload['endpoint_count']} endpoint(s)",
                )
            )

            endpoints = client.get(f"/api/projects/{project_id}/endpoints?spec_id={v1_payload['spec_id']}")
            assert_ok(endpoints.status_code == 200, "Endpoint list request failed.")
            assert_ok(endpoints.json()["endpoint_count"] == 1, "Unexpected endpoint count for V1.")

            endpoint_detail = client.get(
                f"/api/projects/{project_id}/endpoints/{endpoint_id}?spec_id={v1_payload['spec_id']}"
            )
            assert_ok(endpoint_detail.status_code == 200, "Endpoint detail request failed.")
            results.append(CheckResult("docs", True, "Endpoint list and detail both loaded."))

            mock_response = client.get(f"/api/mock/{project_id}/users/1")
            assert_ok(mock_response.status_code == 200, "Mock endpoint did not return 200.")
            mock_payload = mock_response.json()
            assert_ok("id" in mock_payload and "name" in mock_payload, "Mock payload shape is unexpected.")
            results.append(CheckResult("mock", True, f"Mock returned keys: {sorted(mock_payload.keys())}"))

            environments = client.get(f"/api/projects/{project_id}/environments")
            assert_ok(environments.status_code == 200, "Environment list request failed.")
            default_environment_id = environments.json()[0]["id"]

            updated_environment = client.put(
                f"/api/projects/{project_id}/environments/{default_environment_id}",
                json={"name": "local", "variables": {"base_url": echo_base_url, "trace_id": "trace-001"}},
            )
            assert_ok(updated_environment.status_code == 200, "Environment update failed.")
            environment_id = updated_environment.json()["id"]
            results.append(CheckResult("environment", True, f"Updated environment {environment_id}"))

            live_test = client.post(
                f"/api/projects/{project_id}/test-request",
                json={
                    "environment_id": environment_id,
                    "endpoint_id": endpoint_id,
                    "base_url": "{{base_url}}",
                    "method": "GET",
                    "path": "/users/{id}",
                    "path_params": {"id": "1"},
                    "query_params": {"verbose": "true"},
                    "headers": {"X-Trace-Id": "{{trace_id}}"},
                    "body": None,
                    "timeout_ms": 5000,
                },
            )
            assert_ok(live_test.status_code == 200, "Live request test failed.")
            live_payload = live_test.json()
            assert_ok(live_payload["status_code"] == 200, "Live request returned a non-200 status.")
            assert_ok(
                live_payload["response_body"]["trace_id"] == "trace-001",
                "Environment variable substitution did not reach the live request.",
            )
            results.append(CheckResult("live_test", True, live_payload["final_url"]))

            test_case = client.post(
                f"/api/projects/{project_id}/test-cases",
                json={
                    "name": "get-user-detail",
                    "environment_id": environment_id,
                    "endpoint_id": endpoint_id,
                    "base_url": "{{base_url}}",
                    "method": "GET",
                    "path": "/users/{id}",
                    "path_params": {"id": "1"},
                    "query_params": {"verbose": "true"},
                    "headers": {"X-Trace-Id": "{{trace_id}}"},
                    "body": None,
                },
            )
            assert_ok(test_case.status_code == 201, "Saving the test case failed.")

            history = client.get(f"/api/projects/{project_id}/test-history")
            assert_ok(history.status_code == 200 and len(history.json()) >= 1, "Test history was not stored.")
            results.append(CheckResult("history", True, "Test case save and history record succeeded."))

            curl_export = client.post(
                f"/api/projects/{project_id}/export/curl",
                json={
                    "environment_id": environment_id,
                    "endpoint_id": endpoint_id,
                    "base_url": "{{base_url}}",
                    "method": "GET",
                    "path": "/users/{id}",
                    "path_params": {"id": "1"},
                    "query_params": {"verbose": "true"},
                    "headers": {"X-Trace-Id": "{{trace_id}}"},
                    "body": None,
                    "timeout_ms": 5000,
                },
            )
            assert_ok(curl_export.status_code == 200, "Curl export failed.")
            assert_ok("127.0.0.1" in curl_export.json()["command"], "Curl export did not substitute base_url.")
            results.append(CheckResult("curl_export", True, "Curl export substituted environment variables."))

            imported_v2 = client.post(
                f"/api/projects/{project_id}/specs/import",
                files={"file": ("user-service-v2.yaml", read_sample("user-service-v2.yaml"), "application/x-yaml")},
            )
            assert_ok(imported_v2.status_code == 200, "V2 spec import failed.")
            v2_payload = imported_v2.json()

            diff = client.get(
                f"/api/projects/{project_id}/spec-diff?from_spec_id={v1_payload['spec_id']}&to_spec_id={v2_payload['spec_id']}"
            )
            assert_ok(diff.status_code == 200, "Spec diff request failed.")
            diff_payload = diff.json()
            assert_ok(len(diff_payload["added"]) >= 1, "Spec diff did not detect the added endpoint.")
            assert_ok(len(diff_payload["changed"]) >= 1, "Spec diff did not detect the changed endpoint.")
            results.append(CheckResult("diff", True, f"Added={len(diff_payload['added'])}, Changed={len(diff_payload['changed'])}"))

            postman = client.get(f"/api/projects/{project_id}/export/postman?spec_id={v2_payload['spec_id']}")
            assert_ok(postman.status_code == 200, "Postman collection export failed.")
            assert_ok(len(postman.json()["collection"]["item"]) >= 2, "Postman collection item count is unexpected.")

            postman_environment = client.get(
                f"/api/projects/{project_id}/export/postman-environment?environment_id={environment_id}"
            )
            assert_ok(postman_environment.status_code == 200, "Postman environment export failed.")
            env_values = postman_environment.json()["environment"]["values"]
            assert_ok(any(item["key"] == "base_url" for item in env_values), "Postman environment is missing base_url.")
            results.append(CheckResult("exports", True, "Postman collection and environment export both succeeded."))

    finally:
        echo_server.shutdown()
        echo_server.server_close()
        echo_thread.join(timeout=5)

    return results


if __name__ == "__main__":
    checks = run()
    print("ContractFlow smoke test passed.")
    for item in checks:
        print(f"- {item.name}: {item.details}")
