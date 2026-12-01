"""AI Plugin & AI Studio — provider-agnostic AI orchestration for Home Assistant."""

from __future__ import annotations

import logging
import aiohttp
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import Platform
from homeassistant.core import HomeAssistant
from homeassistant.config import vol

from .activity import ActivityLog, async_watch_sentence_triggers
from .const import (
    CONF_MCP_SERVERS,
    CONF_MEMORY_ENABLED,
    DEFAULT_MEMORY_ENABLED,
    DOMAIN,
    CONF_BASE_URL,
    CONF_API_KEY,
    CONF_ACTIVE_MODEL,
    SERVICE_GET_MODELS,
    SERVICE_UPDATE_MODEL,
)
from .diary import DiaryManager
from .music_ducking import async_setup_listening_duck
from .scheduler import Scheduler
from .timer_entities import async_setup_timer_entities
from .tools.ha_llm import HassToolSource
from .tools.ha_local import HALocalToolRegistry
from .tools.mcp_client import MCPToolRegistry
from .tools.memory import MemoryTool
from .voice_id import VoiceIDManager

_LOGGER = logging.getLogger(__name__)

PLATFORMS = [
    Platform.CONVERSATION,
    Platform.AI_TASK,
    Platform.STT,
    Platform.SENSOR,
    Platform.BINARY_SENSOR,
]

_TOOL_REFRESH_DELAY_S = 2.0

async def _async_get_available_models(hass: HomeAssistant, entry: ConfigEntry, call: dict) -> dict:
    """Fetch models from the configured provider."""
    base_url = entry.options.get(CONF_BASE_URL) or entry.data.get(CONF_BASE_URL)
    api_key = entry.options.get(CONF_API_KEY) or entry.data.get(CONF_API_KEY)

    if not base_url:
        return {"error": "No base URL configured in AI Plugin options."}

    async with aiohttp.ClientSession() as session:
        try:
            async with session.get(f"{base_url.rstrip('/')}/models", headers={"Authorization": f"Bearer {api_key}" if api_key else ""}) as resp:
                if resp.status == 200:
                    data = await resp.json()
                    if "data" in data:
                        models = [m["id"] for m in data["data"]]
                    elif "models" in data:
                        models = [m["name"] for m in data["models"]]
                    else:
                        models = []
                    return {"models": models}
                else:
                    return {"error": f"Provider returned status {resp.status}"}
        except Exception as e:
            return {"error": str(e)}

async def _async_update_model(hass: HomeAssistant, entry: ConfigEntry, call: dict) -> None:
    """Update the active model in the configuration entry."""
    new_model = call.get("model")
    if not new_model:
        return
    
    new_options = dict(entry.options)
    new_options[CONF_ACTIVE_MODEL] = new_model
    hass.config_entries.async_update_entry(entry, options=new_options)

async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Set up AI Plugin from a config entry."""
    server_configs: list[dict] = entry.options.get(CONF_MCP_SERVERS, [])
    mcp = MCPToolRegistry(
        server_configs, builtin=HassToolSource(hass), own_hosts=_own_hosts(hass)
    )
    await mcp.async_setup()

    memory = (
        MemoryTool(hass.config.config_dir)
        if entry.options.get(CONF_MEMORY_ENABLED, DEFAULT_MEMORY_ENABLED)
        else None
    )

    ha_local = HALocalToolRegistry(hass)
    voice_id = VoiceIDManager(hass, entry)
    await voice_id.async_load()

    scheduler = Scheduler(hass, entry.entry_id)
    await scheduler.async_load()

    diary = DiaryManager(hass, entry.entry_id)
    await diary.async_load()

    hass.data.setdefault(DOMAIN, {})[entry.entry_id] = {
        "mcp": mcp,
        "memory": memory,
        "ha_local": ha_local,
        "voice_id": voice_id,
        "scheduler": scheduler,
        "diary": diary,
        "activity": ActivityLog(),
    }
    _watch_sentence_triggers(hass, entry)

    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    _schedule_pipeline_sync(hass, entry, voice_id)
    _refresh_tools_on_entity_changes(hass, entry, mcp)

    # AI Studio sidebar panel (Control Center + optional AI Core bridge)
    try:
        from .panel import async_setup_panel  # noqa: PLC0415
        await async_setup_panel(hass, entry)
    except Exception:  # noqa: BLE001 — the assistant works without its page
        _LOGGER.warning("AI Studio: sidebar page not available", exc_info=True)

    # Quieter music while any satellite listens.
    entry.async_on_unload(async_setup_listening_duck(hass))

    # Mirror active voice timers onto timer.ai_plugin_1..3 for dashboards.
    entry.async_on_unload(async_setup_timer_entities(hass))

    # Reload the entry when options change so Orchestrator picks up new settings.
    entry.async_on_unload(entry.add_update_listener(_async_update_listener))

    # Register services for model selection
    hass.services.async_register(DOMAIN, "get_available_models", schema=vol.Schema({{vol.Required("entity_id"): str}}), callback=lambda h, e, c: _async_get_available_models(h, e, c))
    hass.services.async_register(DOMAIN, "update_model", schema=vol.Schema({{vol.Required("model"): str}}), callback=lambda h, e, c: _async_update_model(h, e, c))

    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Unload a config entry — tear down MCP connections first."""
    entry_data: dict | None = hass.data.get(DOMAIN, {}).pop(entry.entry_id, None)
    scheduler: Scheduler | None = (entry_data or {}).get("scheduler")
    if scheduler is not None:
        scheduler.async_unload()
    mcp: MCPToolRegistry | None = (entry_data or {}).get("mcp")
    if mcp is not None:
        await mcp.async_teardown()

    return await hass.config_entries.async_unload_platforms(entry, PLATFORMS)


def _watch_sentence_triggers(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Record turns answered by an automation's sentence trigger in the Live Feed."""
    activity: ActivityLog = hass.data[DOMAIN][entry.entry_id]["activity"]

    def owns(conversation_id: str) -> bool:
        if activity.knows(conversation_id):
            return True
        others = [
            d.get("activity")
            for eid, d in hass.data.get(DOMAIN, {}).items()
            if eid != entry.entry_id and isinstance(d, dict) and d.get("activity")
        ]
        return not others

    try:
        entry.async_on_unload(async_watch_sentence_triggers(hass, activity, owns))
    except Exception:  # noqa: BLE001
        _LOGGER.debug("AI Studio: cannot watch sentence triggers", exc_info=True)


def _own_hosts(hass: HomeAssistant) -> frozenset[str]:
    """The names this Home Assistant is reached by, to know its own MCP server."""
    hosts = {"localhost", "127.0.0.1", "::1", "homeassistant", "homeassistant.local"}
    from urllib.parse import urlparse  # noqa: PLC0415

    for url in (
        getattr(hass.config, "internal_url", None),
        getattr(hass.config, "external_url", None),
    ):
        if isinstance(url, str) and url:
            hosts.add((urlparse(url).hostname or "").lower())
    try:
        from homeassistant.helpers.network import get_url  # noqa: PLC0415

        for kwargs in ({"allow_external": False}, {"allow_internal": False}):
            try:
                hosts.add((urlparse(get_url(hass, **kwargs)).hostname or "").lower())
            except Exception:  # noqa: BLE001
                pass
    except ImportError:
        pass
    local_ip = getattr(getattr(hass.config, "api", None), "local_ip", None)
    if isinstance(local_ip, str):
        hosts.add(local_ip)
    hosts.discard("")
    return frozenset(hosts)


def _schedule_pipeline_sync(hass: HomeAssistant, entry: ConfigEntry, voice_id) -> None:
    """Switch pipelines to the STT pass-through (feature on) or back (off)."""
    from .voice_id import pipelines  # noqa: PLC0415

    async def _sync(_event=None) -> None:
        try:
            if voice_id.enabled:
                hass.async_create_task(voice_id.async_ensure_model())
                await pipelines.async_switch(hass, entry, voice_id)
            elif voice_id.pipeline_originals:
                await pipelines.async_restore(hass, entry, voice_id)
                pipelines.remove_wrapper_entities(hass, entry)
        except Exception:  # noqa: BLE001
            _LOGGER.warning("AI Plugin voice ID: pipeline update failed", exc_info=True)

    if getattr(hass, "is_running", True):
        hass.async_create_task(_sync())
    else:
        from homeassistant.const import EVENT_HOMEASSISTANT_STARTED  # noqa: PLC0415

        hass.bus.async_listen_once(EVENT_HOMEASSISTANT_STARTED, _sync)



def _refresh_tools_on_entity_changes(
    hass: HomeAssistant, entry: ConfigEntry, mcp: MCPToolRegistry
) -> None:
    """Fetch the MCP tool lists again when exposed entities change."""
    from homeassistant.const import EVENT_STATE_CHANGED  # noqa: PLC0415

    pending = None

    def _refresh() -> None:
        nonlocal pending
        pending = None
        hass.async_create_task(mcp.async_refresh_tools())

    def _schedule(*_args) -> None:
        nonlocal pending
        if pending is not None:
            pending.cancel()
        pending = hass.loop.call_later(_TOOL_REFRESH_DELAY_S, _refresh)

    def _entity_added_or_removed(event) -> None:
        data = event.data
        if data.get("old_state") is None or data.get("new_state") is None:
            _schedule()

    def _cancel_pending() -> None:
        if pending is not None:
            pending.cancel()

    if not getattr(hass, "is_running", True):
        from homeassistant.const import EVENT_HOMEASSISTANT_STARTED  # noqa: PLC0415

        async def _started(_event=None) -> None:
            await mcp.async_refresh_tools()

        hass.bus.async_listen_once(EVENT_HOMEASSISTANT_STARTED, _started)
    entry.async_on_unload(_cancel_pending)
    entry.async_on_unload(
        hass.bus.async_listen(EVENT_STATE_CHANGED, _entity_added_or_removed)
    )
    try:
        from homeassistant.components.homeassistant.exposed_entities import (  # noqa: PLC0415
            async_listen_entity_updates,
        )

        entry.async_on_unload(
            async_listen_entity_updates(hass, "conversation", _schedule)
        )
    except Exception:  # noqa: BLE001
        _LOGGER.debug("AI Plugin: exposure updates not available", exc_info=True)


async def async_remove_entry(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Integration removed: clean up sidebar panel and restore STT pipelines."""
    try:
        from .panel import async_entry_removed  # noqa: PLC0415

        await async_entry_removed(hass, entry)
    except Exception:  # noqa: BLE001
        _LOGGER.debug("AI Studio: sidebar page cleanup failed", exc_info=True)
    from .voice_id import pipelines  # noqa: PLC0415

    voice_id = VoiceIDManager(hass, entry)
    try:
        await voice_id.async_load()
        if voice_id.pipeline_originals:
            await pipelines.async_restore(hass, entry, voice_id)
        await voice_id.async_remove_storage()
    except Exception:  # noqa: BLE001
        _LOGGER.warning("AI Plugin voice ID: cleanup on removal failed", exc_info=True)
    try:
        await Scheduler(hass, entry.entry_id).async_remove_storage()
    except Exception:  # noqa: BLE001
        _LOGGER.warning("AI Plugin scheduler: cleanup on removal failed", exc_info=True)
    try:
        diary = DiaryManager(hass, entry.entry_id)
        await diary.async_load()
        await diary.async_remove_storage()
    except Exception:  # noqa: BLE001
        _LOGGER.warning("AI Plugin diary: cleanup on removal failed", exc_info=True)


async def _async_update_listener(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Reload the entry when options change."""
    await hass.config_entries.async_reload(entry.entry_id)