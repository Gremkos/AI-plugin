"""The AI Studio page in Home Assistant's sidebar.

Web component (frontend/ai-studio-panel.js) and its ES modules, served from this
folder, talk to the admin-only websocket commands in api.py and agent.py.
"""

from __future__ import annotations

import hashlib
import logging
from pathlib import Path

from aiohttp import web
from homeassistant.components.http import HomeAssistantView
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant

from ..const import CONF_SHOW_PANEL, DEFAULT_SHOW_PANEL, DOMAIN

_LOGGER = logging.getLogger(__name__)

PANEL_URL_PATH = "ai-studio"
STATIC_URL = "/ai_studio_static"
WEBCOMPONENT = "ai-studio-panel"
_JS = "ai-studio-panel.js"
_FRONTEND = Path(__file__).parent / "frontend"
_STATE_KEY = "ai_studio_panel"


class _AIStudioStaticView(HomeAssistantView):
    """Serve frontend ES modules (including subfolders) with JS MIME types."""

    url = f"{STATIC_URL}/{{filename:.*}}"
    name = "ai_studio_static"
    requires_auth = False

    def __init__(self, hass: HomeAssistant, base_dir: Path) -> None:
        self._hass = hass
        self._base_dir = base_dir.resolve()

    async def get(self, request: web.Request, filename: str) -> web.StreamResponse:
        target = (self._base_dir / filename).resolve()
        if not target.is_relative_to(self._base_dir) or not target.is_file():
            return web.Response(status=404, text="Not found")

        if target.suffix in {".js", ".mjs"}:
            body = await self._hass.async_add_executor_job(target.read_bytes)
            return web.Response(
                body=body,
                content_type="application/javascript",
                charset="utf-8",
                headers={"Cache-Control": "no-cache"},
            )

        return web.FileResponse(target, headers={"Cache-Control": "no-cache"})


def _state(hass: HomeAssistant) -> dict:
    return hass.data.setdefault(
        _STATE_KEY, {"api": False, "static": False, "panel": False}
    )


def _wanted(hass: HomeAssistant, skip_entry_id: str | None = None) -> bool:
    """True while an entry (other than ``skip_entry_id``) wants the sidebar page."""
    for entry in hass.config_entries.async_entries(DOMAIN):
        if entry.entry_id == skip_entry_id or entry.disabled_by:
            continue
        if entry.options.get(CONF_SHOW_PANEL, DEFAULT_SHOW_PANEL):
            return True
    return False


def _file_hash() -> str:
    if not _FRONTEND.exists():
        return "dev"
    digest = hashlib.sha1()
    for path in sorted(_FRONTEND.rglob("*.js")):
        digest.update(path.read_bytes())
    return digest.hexdigest()[:10]


async def async_setup_panel(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Register the websocket commands, static frontend and sidebar entry."""
    state = _state(hass)
    if not state["api"]:
        from .agent import async_register_agent_commands  # noqa: PLC0415
        from .api import async_register_commands  # noqa: PLC0415

        async_register_commands(hass)
        async_register_agent_commands(hass)
        state["api"] = True
    if not _wanted(hass):
        await async_remove_panel(hass)
        return
    if state["panel"]:
        return
    try:
        _FRONTEND.mkdir(parents=True, exist_ok=True)
        if not state["static"]:
            hass.http.register_view(_AIStudioStaticView(hass, _FRONTEND))
            state["static"] = True
        version = await hass.async_add_executor_job(_file_hash)
        from homeassistant.components import panel_custom  # noqa: PLC0415

        await panel_custom.async_register_panel(
            hass,
            frontend_url_path=PANEL_URL_PATH,
            webcomponent_name=WEBCOMPONENT,
            sidebar_title="AI Studio",
            sidebar_icon="mdi:creation",
            module_url=f"{STATIC_URL}/{_JS}?v={version}",
            require_admin=True,
            config={},
        )
        state["panel"] = True
    except Exception:  # noqa: BLE001 — the assistant works without its page
        _LOGGER.warning("AI Studio: could not add the sidebar page", exc_info=True)


async def async_remove_panel(hass: HomeAssistant) -> None:
    state = _state(hass)
    if not state["panel"]:
        return
    try:
        from homeassistant.components import frontend  # noqa: PLC0415

        frontend.async_remove_panel(hass, PANEL_URL_PATH)
    except Exception:  # noqa: BLE001
        _LOGGER.debug("AI Studio: could not remove the sidebar page", exc_info=True)
    state["panel"] = False


async def async_entry_removed(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Integration entry deleted: remove sidebar panel when no entry wants it."""
    if not _wanted(hass, skip_entry_id=entry.entry_id):
        await async_remove_panel(hass)