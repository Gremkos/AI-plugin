"""Pure helper logic for the AI Studio backend (no Home Assistant dependency).

Secrets never travel to the browser: API keys, search keys, AI Core admin key,
MCP tokens and MCP environment values go out as "set" or "not set".
"""

from __future__ import annotations

from typing import Any
from urllib.parse import urlparse

from ..const import (
    CONF_AI_CORE_API_KEY,
    CONF_API_KEY,
    CONF_BRAVE_API_KEY,
    CONF_TAVILY_API_KEY,
)

SECRET_FIELDS = frozenset(
    {
        CONF_API_KEY,
        CONF_BRAVE_API_KEY,
        CONF_TAVILY_API_KEY,
        CONF_AI_CORE_API_KEY,
    }
)


def valid_url(url: str) -> bool:
    try:
        parsed = urlparse(url)
    except ValueError:
        return False
    return parsed.scheme in ("http", "https") and bool(parsed.netloc)


def form_fields(
    serialized: list[dict[str, Any]],
    options: dict[str, Any],
    labels: dict[str, str],
    helps: dict[str, str],
) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    """Serialized schema -> (fields for the page, their current values)."""
    fields: list[dict[str, Any]] = []
    values: dict[str, Any] = {}
    for item in serialized:
        name = item.get("name")
        if not name:
            continue
        field = {k: v for k, v in item.items() if k not in ("default", "description")}
        field["label"] = labels.get(name) or name.replace("_", " ").capitalize()
        if helps.get(name):
            field["help"] = helps[name]
        if name in SECRET_FIELDS:
            field["secret"] = True
            field["is_set"] = bool(options.get(name))
        else:
            suggested = (item.get("description") or {}).get("suggested_value")
            value = suggested if suggested is not None else item.get("default")
            if value is not None:
                values[name] = value
        fields.append(field)
    return fields, values


def clean_values(values: dict[str, Any]) -> dict[str, Any]:
    """Drop None and empty strings except on secret fields (where "" means remove)."""
    out: dict[str, Any] = {}
    for key, value in values.items():
        if value is None:
            continue
        if value == "" and key not in SECRET_FIELDS:
            continue
        out[key] = value
    return out


def mask_servers(servers: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """MCP servers as the page sees them, secrets replaced by boolean flags."""
    out = []
    for i, server in enumerate(servers):
        if server.get("transport") == "stdio":
            out.append(
                {
                    "index": i,
                    "transport": "stdio",
                    "command": server.get("command", ""),
                    "args": list(server.get("args") or []),
                    "env": [
                        {"name": k, "is_set": bool(v)}
                        for k, v in (server.get("env") or {}).items()
                    ],
                }
            )
        else:
            out.append(
                {
                    "index": i,
                    "transport": server.get("transport") or "http",
                    "url": server.get("url", ""),
                    "token_set": bool(server.get("token")),
                }
            )
    return out


def merge_servers(
    old: list[dict[str, Any]], incoming: list[dict[str, Any]]
) -> tuple[list[dict[str, Any]], list[dict[str, str]]]:
    """Merge edited MCP servers from the UI while preserving untouched secrets."""
    servers: list[dict[str, Any]] = []
    errors: list[dict[str, str]] = []
    for pos, item in enumerate(incoming):
        idx = item.get("index")
        before = old[idx] if isinstance(idx, int) and 0 <= idx < len(old) else {}
        if item.get("transport") == "stdio":
            command = str(item.get("command") or "").strip()
            if not command:
                errors.append({"index": pos, "field": "command", "error": "command_required"})
                continue
            args = item.get("args") or []
            if isinstance(args, str):
                args = args.split()
            server: dict[str, Any] = {
                "transport": "stdio",
                "command": command,
                "args": [str(a) for a in args if str(a).strip()],
            }
            old_env = before.get("env") or {}
            env: dict[str, str] = {}
            for var in item.get("env") or []:
                name = str(var.get("name") or "").strip()
                if not name:
                    continue
                if "value" in var and var["value"] is not None:
                    if str(var["value"]).strip():
                        env[name] = str(var["value"]).strip()
                elif name in old_env:
                    env[name] = old_env[name]
                elif var.get("from") in old_env:
                    env[name] = old_env[var["from"]]
            if env:
                server["env"] = env
            servers.append(server)
        else:
            url = str(item.get("url") or "").strip()
            if not valid_url(url):
                errors.append({"index": pos, "field": "url", "error": "invalid_url"})
                continue
            server = {"transport": item.get("transport") or "http", "url": url}
            if "token" in item and item["token"] is not None:
                if str(item["token"]).strip():
                    server["token"] = str(item["token"]).strip()
            elif before.get("token"):
                server["token"] = before["token"]
            servers.append(server)
    return servers, errors


def preset_server(preset: dict[str, Any], value: str | None) -> dict[str, Any] | None:
    """Build a stdio server dict from a preset."""
    if "args_template" in preset:
        value = (value or "").strip()
        if not value:
            return None
        args = [a.replace("{value}", value) for a in preset["args_template"]]
    else:
        args = list(preset.get("args") or [])
    return {"transport": "stdio", "command": preset["command"], "args": args}


def memory_owner(key: str, persons: dict[str, dict[str, Any]], users: dict[str, str]) -> str:
    """Display name for a memory file key (user id, person_<slug>, anonymous)."""
    if key == "anonymous":
        return "Unrecognised voices"
    if key.startswith("person_"):
        pid = "person." + key[len("person_") :]
        return str((persons.get(pid) or {}).get("name") or pid)
    for info in persons.values():
        if info.get("user_id") == key:
            return str(info.get("name"))
    return users.get(key) or key


_MAX_FACT = 500


def valid_memory_key(key: str) -> bool:
    """Validate a memory file key from the UI."""
    return bool(key) and len(key) <= 80 and all(c.isalnum() or c == "_" for c in key)


def edit_facts(
    facts: list[str], index: int | None, expected: str | None, new: str | None
) -> list[str] | None:
    """Apply a single add/edit/delete operation with optimistic concurrency check."""
    out = list(facts)
    if new is not None:
        new = " ".join(str(new).split())[:_MAX_FACT]
        if not new:
            return None
        others = [f for i, f in enumerate(out) if i != index]
        if new.lower() in (f.lower() for f in others):
            return None
    if index is None:
        if new is None:
            return None
        out.append(new)
        return out
    if not (0 <= index < len(out)) or out[index] != expected:
        return None
    if new is None:
        out.pop(index)
    else:
        out[index] = new
    return out