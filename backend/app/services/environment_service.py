import re
from typing import Any


VARIABLE_PATTERN = re.compile(r"\{\{\s*([a-zA-Z0-9_\-\.]+)\s*\}\}")


def apply_variables(value: Any, variables: dict[str, str]) -> Any:
    if isinstance(value, str):
        return VARIABLE_PATTERN.sub(lambda match: variables.get(match.group(1), match.group(0)), value)

    if isinstance(value, list):
        return [apply_variables(item, variables) for item in value]

    if isinstance(value, dict):
        return {key: apply_variables(item, variables) for key, item in value.items()}

    return value


def fill_path_template(path: str, path_params: dict[str, str]) -> str:
    result = path
    for key, value in path_params.items():
        result = result.replace(f"{{{key}}}", value)
    return result
