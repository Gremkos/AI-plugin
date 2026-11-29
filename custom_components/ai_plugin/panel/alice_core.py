"""Server-side bridge between Home Assistant (AI Studio) and any AI Core backend.

The ADMIN_API_KEY never leaves Home Assistant. All requests are sent from the
HA backend over the local network using HA's shared aiohttp ClientSession.
"""

from __future__ import annotations

import asyncio
import re
import socket
from typing import Any
from urllib.parse import urlencode

import aiohttp

from homeassistant.core import HomeAssistant
from homeassistant.helpers.aiohttp_client import async_get_clientsession

from ..const import (
    CONF_AI_CORE_API_KEY,
    CONF_AI_CORE_API_PREFIX,
    CONF_AI_CORE_ENABLED,
    CONF_AI_CORE_URL,
    CONF_AI_CORE_WOL_MAC,
    DEFAULT_AI_CORE_API_PREFIX,
    DEFAULT_AI_CORE_ENABLED,
    DEFAULT_AI_CORE_URL,
    DEFAULT_AI_CORE_WOL_MAC,
)

_MAC_RE = re.compile(r"^[0-9a-fA-F]{12}$")


class AICoreError(Exception):
    """Raised when an AI Core call fails (offline, auth, or HTTP error)."""

    def __init__(self, code: str, message: str, status: int | None = None) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status


def normalize_api_prefix(prefix: str | None) -> str:
    """Normalize an admin API prefix (e.g. '/api/admin/v1' or custom path)."""
    clean = str(prefix or "").strip()
    if not clean:
        return DEFAULT_AI_CORE_API_PREFIX
    if not clean.startswith("/"):
        clean = "/" + clean
    return clean.rstrip("/")


def core_settings(options: dict[str, Any]) -> dict[str, Any]:
    """Read normalized AI Core connection settings from entry options."""
    return {
        "enabled": bool(options.get(CONF_AI_CORE_ENABLED, DEFAULT_AI_CORE_ENABLED)),
        "url": str(options.get(CONF_AI_CORE_URL, DEFAULT_AI_CORE_URL) or "").strip().rstrip("/"),
        "api_prefix": normalize_api_prefix(
            options.get(CONF_AI_CORE_API_PREFIX, DEFAULT_AI_CORE_API_PREFIX)
        ),
        "api_key": str(options.get(CONF_AI_CORE_API_KEY, "") or "").strip(),
        "wol_mac": str(options.get(CONF_AI_CORE_WOL_MAC, DEFAULT_AI_CORE_WOL_MAC) or "").strip(),
    }


def _build_url(base_url: str, api_prefix: str, path: str, query: dict[str, Any] | None = None) -> str:
    rel = path if path.startswith("/") else f"/{path}"
    full = f"{base_url.rstrip('/')}{api_prefix}{rel}"
    if query:
        filtered = {k: v for k, v in query.items() if v is not None}
        if filtered:
            full = f"{full}?{urlencode(filtered)}"
    return full


async def async_core_request(
    hass: HomeAssistant,
    options: dict[str, Any],
    method: str,
    path: str,
    *,
    json_body: Any = None,
    query: dict[str, Any] | None = None,
    timeout_s: float = 8.0,
    override_url: str | None = None,
    override_prefix: str | None = None,
    override_key: str | None = None,
) -> dict[str, Any]:
    """Send an authenticated request to the configured AI Core admin API."""
    cfg = core_settings(options)
    base_url = (override_url if override_url is not None else cfg["url"]).strip().rstrip("/")
    api_prefix = normalize_api_prefix(
        override_prefix if override_prefix is not None else cfg["api_prefix"]
    )
    api_key = (override_key if override_key is not None else cfg["api_key"]).strip()

    if not base_url:
        raise AICoreError("not_configured", "AI Core URL ist nicht konfiguriert.")

    url = _build_url(base_url, api_prefix, path, query)
    headers: dict[str, str] = {"Accept": "application/json"}
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"

    session = async_get_clientsession(hass)
    timeout = aiohttp.ClientTimeout(total=timeout_s)

    try:
        async with session.request(
            method.upper(),
            url,
            json=json_body,
            headers=headers,
            timeout=timeout,
        ) as resp:
            ct = resp.headers.get("Content-Type", "")
            if "application/json" in ct:
                data = await resp.json(content_type=None)
            else:
                text = await resp.text()
                data = {"detail": text[:300]}

            if resp.status == 401:
                raise AICoreError(
                    "unauthorized",
                    "ADMIN_API_KEY abgelehnt (401). Bitte Key in den AI-Core-Einstellungen prüfen.",
                    status=401,
                )
            if resp.status == 403:
                raise AICoreError(
                    "forbidden",
                    f"Zugriff verweigert (403): {data.get('detail', 'IP-Whitelist in AI Core prüfen.')}",
                    status=403,
                )
            if resp.status >= 400:
                detail = data.get("detail") or data.get("error") or f"HTTP {resp.status}"
                raise AICoreError("http_error", str(detail), status=resp.status)

            return data if isinstance(data, dict) else {"result": data}

    except AICoreError:
        raise
    except (aiohttp.ClientConnectorError, aiohttp.ServerDisconnectedError, asyncio.TimeoutError, TimeoutError):
        raise AICoreError(
            "offline",
            "AI Core ist aktuell nicht erreichbar (PC schläft oder Dienst offline).",
        ) from None
    except aiohttp.ClientError as exc:
        raise AICoreError("connection_error", f"Verbindungsfehler: {exc}") from None


def _send_wol_sync(mac_address: str) -> str:
    """Send a Wake-on-LAN magic packet over UDP broadcast (pure stdlib)."""
    cleaned = re.sub(r"[^0-9a-fA-F]", "", mac_address or "")
    if not _MAC_RE.match(cleaned):
        raise ValueError("Ungültige MAC-Adresse (Format z.B. AA:BB:CC:DD:EE:FF).")
    mac_bytes = bytes.fromhex(cleaned)
    packet = b"\xff" * 6 + mac_bytes * 16
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
        sock.sendto(packet, ("255.255.255.255", 9))
    return ":".join(cleaned[i : i + 2].upper() for i in range(0, 12, 2))


async def async_send_wol(hass: HomeAssistant, mac_address: str) -> str:
    """Send Wake-on-LAN magic packet without blocking HA's event loop."""
    return await hass.async_add_executor_job(_send_wol_sync, mac_address)