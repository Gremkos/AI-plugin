"""Admin-only websocket commands behind the AI Studio sidebar page.

Combines AI Plugin controls (settings, live feed, voice ID, MCP, memory) with
the optional server-side proxy to any AI Core backend.
"""

from __future__ import annotations

import logging
import os
import time
from typing import Any
from urllib.parse import urlparse

import voluptuous as vol

from homeassistant import config_entries
from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import selector

from ..const import (
    BACKEND_SEARXNG,
    CONF_ADMIN_MCP_ENABLED,
    CONF_ADMIN_PERSON,
    CONF_AI_CORE_API_KEY,
    CONF_AI_CORE_API_PREFIX,
    CONF_AI_CORE_ENABLED,
    CONF_AI_CORE_URL,
    CONF_AI_CORE_WOL_MAC,
    CONF_API_KEY,
    CONF_AUDIO_INPUT_ENABLED,
    CONF_AUTO_DUCKING,
    CONF_BASE_URL,
    CONF_CAMERA_VISION_ENABLED,
    CONF_CONTEXT_WINDOW,
    CONF_CONVERSATION_MEMORY,
    CONF_DIARY_DAYS,
    CONF_ENABLE_THINKING,
    CONF_EPHEMERAL_FILTER_ENABLED,
    CONF_EPHEMERAL_PREFIXES,
    CONF_FEEDBACK_LOOP_DEVICES,
    CONF_KEEP_ALIVE,
    CONF_LOCATION_ENTITY,
    CONF_MAX_RESULTS,
    CONF_MAX_TOKENS,
    CONF_MAX_TOOL_ITERATIONS,
    CONF_MCP_SERVERS,
    CONF_MODEL,
    CONF_OFFLINE_FALLBACK,
    CONF_PANEL_THEME,
    CONF_RESPONSE_TIMEOUT,
    CONF_SEARXNG_URL,
    CONF_SHOW_PANEL,
    CONF_TEMPERATURE,
    CONF_TIMER_ANNOUNCE_CHIME,
    CONF_TOP_P,
    CONF_VOICE_ID_ENABLED,
    CONF_VOICE_ID_MARGIN,
    CONF_VOICE_ID_THRESHOLD,
    CONF_VOICE_ID_VOICE_ENROLL,
    CONF_WEB_SEARCH_BACKEND,
    CONF_WEB_SEARCH_ENABLED,
    CONF_WORKER_STATUS_ENTITY,
    DEFAULT_ADMIN_MCP_ENABLED,
    DEFAULT_AI_CORE_API_PREFIX,
    DEFAULT_AI_CORE_ENABLED,
    DEFAULT_AI_CORE_URL,
    DEFAULT_AI_CORE_WOL_MAC,
    DEFAULT_BASE_URL,
    DEFAULT_EPHEMERAL_PREFIXES,
    DEFAULT_OFFLINE_FALLBACK,
    DEFAULT_PANEL_THEME,
    DEFAULT_SHOW_PANEL,
    DEFAULT_VOICE_ID_ENABLED,
    DEFAULT_VOICE_ID_VOICE_ENROLL,
    DEFAULT_WEB_SEARCH_BACKEND,
    DOMAIN,
    ERROR_INVALID_URL,
    ERROR_MODEL_NO_TOOLS,
    ERROR_MODEL_REQUIRED,
    FEATURE_TOOLS,
    PANEL_THEME_HA,
    PANEL_THEME_STUDIO,
)
from .ai_core import (
    AICoreError,
    async_core_request,
    async_send_wol,
    core_settings,
    normalize_api_prefix,
)
from .logic import (
    SECRET_FIELDS,
    clean_values,
    edit_facts,
    form_fields,
    mask_servers,
    memory_owner,
    merge_servers,
    preset_server,
    valid_memory_key,
    valid_url,
)

_LOGGER = logging.getLogger(__name__)

_HEALTH_TTL_S = 30.0
_HISTORY = 40
_health_cache: dict[str, tuple[float, dict[str, Any]]] = {}
_health_history: dict[str, list[dict[str, Any]]] = {}

_ENTRY = {vol.Optional("entry_id"): str}

_AI_CORE_LABELS: dict[str, dict[str, str]] = {
    "de": {
        CONF_AI_CORE_ENABLED: "AI Core Verbindung aktivieren",
        CONF_AI_CORE_URL: "AI Core Server-URL",
        CONF_AI_CORE_API_PREFIX: "Admin-API Endpunkt-Präfix",
        CONF_AI_CORE_API_KEY: "Admin-API-Key (Write-Only)",
        CONF_AI_CORE_WOL_MAC: "Wake-on-LAN MAC-Adresse (optional)",
        CONF_SHOW_PANEL: "AI Studio in der Seitenleiste anzeigen",
        CONF_PANEL_THEME: "Design",
    },
    "en": {
        CONF_AI_CORE_ENABLED: "Enable AI Core connection",
        CONF_AI_CORE_URL: "AI Core Server URL",
        CONF_AI_CORE_API_PREFIX: "Admin API endpoint prefix",
        CONF_AI_CORE_API_KEY: "Admin API Key (write-only)",
        CONF_AI_CORE_WOL_MAC: "Wake-on-LAN MAC address (optional)",
        CONF_SHOW_PANEL: "Show AI Studio in sidebar",
        CONF_PANEL_THEME: "Theme",
    },
}

_AI_CORE_HELPS: dict[str, dict[str, str]] = {
    "de": {
        CONF_AI_CORE_ENABLED: "Bindet einen externen AI-Core-Server serverseitig in AI Studio ein.",
        CONF_AI_CORE_URL: "Basis-URL deines AI-Core-Servers im LAN (z. B. http://192.168.178.50:8001).",
        CONF_AI_CORE_API_PREFIX: "Frei wählbarer Admin-API-Pfad des Zielservers (Standard: /api/admin/v1).",
        CONF_AI_CORE_API_KEY: "Wird sicher serverseitig in Home Assistant gespeichert und niemals an den Browser übertragen.",
        CONF_AI_CORE_WOL_MAC: "Ermöglicht das Aufwecken des AI-Core-PCs direkt aus AI Studio, wenn er schläft (z. B. AA:BB:CC:DD:EE:FF).",
        CONF_SHOW_PANEL: "Zeigt den Eintrag 'AI Studio' für Administratoren in der Home-Assistant-Seitenleiste an.",
        CONF_PANEL_THEME: "Wählt zwischen dem Cyan/Magenta-Glas-Look (AI Studio) und deinem aktiven Home-Assistant-Design.",
    },
    "en": {
        CONF_AI_CORE_ENABLED: "Links an external AI Core server into AI Studio via Home Assistant's backend.",
        CONF_AI_CORE_URL: "Base URL of your AI Core server on the LAN (e.g. http://192.168.178.50:8001).",
        CONF_AI_CORE_API_PREFIX: "Custom Admin API path prefix of your backend (default: /api/admin/v1).",
        CONF_AI_CORE_API_KEY: "Stored strictly server-side in Home Assistant and never sent to the browser.",
        CONF_AI_CORE_WOL_MAC: "Allows waking a sleeping AI Core host directly from AI Studio (e.g. AA:BB:CC:DD:EE:FF).",
        CONF_SHOW_PANEL: "Shows the admin-only 'AI Studio' entry in Home Assistant's sidebar.",
        CONF_PANEL_THEME: "Choose between the Cyan/Magenta glass look (AI Studio) and your active Home Assistant theme.",
    },
}


# ── helpers ──────────────────────────────────────────────────────────────────


def _is_german(hass: HomeAssistant, language: str | None) -> bool:
    lang = (language or hass.config.language or "en").lower()
    return lang.startswith("de")


def _loaded(hass: HomeAssistant, entry_id: str | None):
    data = hass.data.get(DOMAIN, {})
    for entry in hass.config_entries.async_entries(DOMAIN):
        if entry_id and entry.entry_id != entry_id:
            continue
        if isinstance(data.get(entry.entry_id), dict):
            return entry, data[entry.entry_id]
    return None, None


def _need_entry(hass: HomeAssistant, connection, msg):
    entry, data = _loaded(hass, msg.get("entry_id"))
    if entry is None:
        connection.send_error(msg["id"], "not_loaded", "AI Plugin is not loaded.")
    return entry, data


def _safe_mcp_status(mcp: Any) -> list[dict[str, Any]]:
    if mcp is not None and hasattr(mcp, "server_status"):
        try:
            return list(mcp.server_status())
        except Exception:  # noqa: BLE001
            return []
    return []


def _safe_mcp_builtin_count(mcp: Any) -> int:
    if mcp is not None and hasattr(mcp, "builtin_tool_count"):
        try:
            return int(mcp.builtin_tool_count())
        except Exception:  # noqa: BLE001
            return 0
    return 0


def _device_name(hass: HomeAssistant, device_id: str | None) -> str | None:
    if not device_id:
        return None
    from homeassistant.helpers import device_registry as dr  # noqa: PLC0415

    dev = dr.async_get(hass).async_get(device_id)
    if dev is None:
        return None
    return dev.name_by_user or dev.name


async def _labels(hass: HomeAssistant, language: str | None) -> dict[str, str]:
    from homeassistant.helpers.translation import async_get_translations  # noqa: PLC0415

    lang = language or hass.config.language or "en"
    found = await async_get_translations(hass, lang, "options", {DOMAIN})
    if lang != "en":
        base = await async_get_translations(hass, "en", "options", {DOMAIN})
        found = {**base, **found}
    return found


def _step_text(
    labels: dict[str, str], steps: list[str], is_de: bool
) -> tuple[dict, dict, str, str]:
    names: dict[str, str] = {}
    helps: dict[str, str] = {}
    title = description = ""
    prefix = f"component.{DOMAIN}.options.step."
    for step in steps:
        for key, text in labels.items():
            if not key.startswith(prefix + step + "."):
                continue
            rest = key[len(prefix + step) + 1 :]
            if rest.startswith("data."):
                names.setdefault(rest[5:], text)
            elif rest.startswith("data_description."):
                helps.setdefault(rest[17:], text)
            elif rest == "title" and not title:
                title = text
            elif rest == "description" and not description:
                description = text
    loc = "de" if is_de else "en"
    for k, v in _AI_CORE_LABELS[loc].items():
        names.setdefault(k, v)
    for k, v in _AI_CORE_HELPS[loc].items():
        helps.setdefault(k, v)
    return names, helps, title, description


def _serialize(schema: vol.Schema) -> list[dict[str, Any]]:
    from homeassistant.helpers import config_validation as cv  # noqa: PLC0415

    try:
        import probatio  # noqa: PLC0415

        return probatio.to_field_list(schema, custom_serializer=cv.custom_serializer)
    except ImportError:
        import voluptuous_serialize  # noqa: PLC0415

        return voluptuous_serialize.convert(schema, custom_serializer=cv.custom_serializer)


# ── schemas matching Gremkos/AI-plugin fork + AI Core ────────────────────────


def _provider_schema(options: dict[str, Any]) -> vol.Schema:
    return vol.Schema(
        {
            vol.Required(
                CONF_BASE_URL, default=options.get(CONF_BASE_URL, DEFAULT_BASE_URL)
            ): selector.TextSelector(
                selector.TextSelectorConfig(type=selector.TextSelectorType.URL)
            ),
            vol.Optional(CONF_API_KEY): selector.TextSelector(
                selector.TextSelectorConfig(type=selector.TextSelectorType.PASSWORD)
            ),
            vol.Required(
                CONF_MODEL, default=options.get(CONF_MODEL, "")
            ): selector.TextSelector(),
        }
    )


def _web_search_schema(options: dict[str, Any]) -> vol.Schema:
    from ..config_flow.schemas import _web_search_schema as base  # noqa: PLC0415

    schema = dict(base(options).schema)
    schema[vol.Optional(CONF_SEARXNG_URL, default=options.get(CONF_SEARXNG_URL, ""))] = (
        selector.TextSelector(selector.TextSelectorConfig(type=selector.TextSelectorType.URL))
    )
    return vol.Schema(schema)


def _system_fallback_with_panel_schema(
    options: dict[str, Any], is_de: bool = True
) -> vol.Schema:
    from ..config_flow.schemas import _system_fallback_schema  # noqa: PLC0415

    schema = dict(_system_fallback_schema(options).schema)
    schema[
        vol.Optional(
            CONF_SHOW_PANEL,
            default=options.get(CONF_SHOW_PANEL, DEFAULT_SHOW_PANEL),
        )
    ] = selector.BooleanSelector()
    schema[
        vol.Optional(
            CONF_PANEL_THEME,
            default=options.get(CONF_PANEL_THEME, DEFAULT_PANEL_THEME),
        )
    ] = selector.SelectSelector(
        selector.SelectSelectorConfig(
            options=[
                {
                    "value": PANEL_THEME_STUDIO,
                    "label": "AI Studio (Cyan/Magenta Glas)"
                    if is_de
                    else "AI Studio (Cyan/Magenta Glass)",
                },
                {
                    "value": PANEL_THEME_HA,
                    "label": "Home Assistant (Aktives HA-Design)"
                    if is_de
                    else "Home Assistant (Active HA Theme)",
                },
            ],
            mode=selector.SelectSelectorMode.DROPDOWN,
        )
    )
    return vol.Schema(schema)


def _admin_mcp_schema(options: dict[str, Any]) -> vol.Schema:
    return vol.Schema(
        {
            vol.Optional(
                CONF_ADMIN_MCP_ENABLED,
                default=options.get(CONF_ADMIN_MCP_ENABLED, DEFAULT_ADMIN_MCP_ENABLED),
            ): selector.BooleanSelector(),
            vol.Optional(
                CONF_ADMIN_PERSON,
                description={"suggested_value": options.get(CONF_ADMIN_PERSON)},
            ): selector.EntitySelector(selector.EntitySelectorConfig(domain="person")),
        }
    )


def _ai_core_schema(options: dict[str, Any]) -> vol.Schema:
    return vol.Schema(
        {
            vol.Optional(
                CONF_AI_CORE_ENABLED,
                default=options.get(CONF_AI_CORE_ENABLED, DEFAULT_AI_CORE_ENABLED),
            ): selector.BooleanSelector(),
            vol.Optional(
                CONF_AI_CORE_URL,
                default=options.get(CONF_AI_CORE_URL, DEFAULT_AI_CORE_URL),
            ): selector.TextSelector(
                selector.TextSelectorConfig(type=selector.TextSelectorType.URL)
            ),
            vol.Optional(
                CONF_AI_CORE_API_PREFIX,
                default=options.get(CONF_AI_CORE_API_PREFIX, DEFAULT_AI_CORE_API_PREFIX),
            ): selector.TextSelector(),
            vol.Optional(CONF_AI_CORE_API_KEY): selector.TextSelector(
                selector.TextSelectorConfig(type=selector.TextSelectorType.PASSWORD)
            ),
            vol.Optional(
                CONF_AI_CORE_WOL_MAC,
                default=options.get(CONF_AI_CORE_WOL_MAC, DEFAULT_AI_CORE_WOL_MAC),
            ): selector.TextSelector(),
        }
    )


def _voice_schema_safe(options: dict[str, Any]) -> vol.Schema:
    try:
        from ..config_flow.voice_id_steps import voice_id_settings_schema  # noqa: PLC0415

        return voice_id_settings_schema(options)
    except Exception:  # noqa: BLE001
        return vol.Schema(
            {
                vol.Optional(
                    CONF_VOICE_ID_ENABLED,
                    default=options.get(CONF_VOICE_ID_ENABLED, DEFAULT_VOICE_ID_ENABLED),
                ): selector.BooleanSelector(),
                vol.Optional(
                    CONF_VOICE_ID_VOICE_ENROLL,
                    default=options.get(
                        CONF_VOICE_ID_VOICE_ENROLL, DEFAULT_VOICE_ID_VOICE_ENROLL
                    ),
                ): selector.BooleanSelector(),
                vol.Optional(
                    CONF_VOICE_ID_THRESHOLD,
                    default=options.get(CONF_VOICE_ID_THRESHOLD, 0.35),
                ): selector.NumberSelector(
                    selector.NumberSelectorConfig(min=0.1, max=0.95, step=0.05)
                ),
                vol.Optional(
                    CONF_VOICE_ID_MARGIN,
                    default=options.get(CONF_VOICE_ID_MARGIN, 0.10),
                ): selector.NumberSelector(
                    selector.NumberSelectorConfig(min=0.0, max=0.5, step=0.02)
                ),
            }
        )


async def _sections(
    hass: HomeAssistant, options: dict[str, Any], is_de: bool = True
) -> list[tuple[str, list[str], vol.Schema]]:
    from ..config_flow.schemas import (  # noqa: PLC0415
        _llm_settings_schema,
        _memory_schema,
        _tools_schema,
        _vision_audio_schema,
    )

    chime_options: list[dict[str, str]] = []
    try:
        from ..satellite_speech import discover_timer_chimes  # noqa: PLC0415

        chime_options = await hass.async_add_executor_job(discover_timer_chimes, hass)
    except Exception:  # noqa: BLE001
        pass

    return [
        ("provider", ["provider_settings", "provider_model"], _provider_schema(options)),
        ("llm_settings", ["llm_settings"], _llm_settings_schema(options)),
        (
            "vision_audio",
            ["vision_audio"],
            _vision_audio_schema(options, chime_options),
        ),
        (
            "system_fallback",
            ["system_fallback"],
            _system_fallback_with_panel_schema(options, is_de),
        ),
        ("web_search", ["web_search", "searxng"], _web_search_schema(options)),
        ("memory", ["memory"], _memory_schema(options)),
        ("tools", ["tools"], _tools_schema(options)),
        ("admin_mcp", ["mcp_servers"], _admin_mcp_schema(options)),
        ("voice", ["voice_id_settings"], _voice_schema_safe(options)),
        ("ai_core", ["ai_core"], _ai_core_schema(options)),
    ]


async def _section_payload(
    hass, options, labels, sid, steps, schema, is_de: bool = True
) -> dict[str, Any]:
    names, helps, title, description = _step_text(labels, steps, is_de)
    if sid == "ai_core" and not title:
        title = "AI Core Verbindung" if is_de else "AI Core Connection"
        description = (
            "Verbindet ein externes AI-Core-Backend sicher über Home Assistant."
            if is_de
            else "Connects an external AI Core backend securely through Home Assistant."
        )
    elif sid == "admin_mcp" and not title:
        title = "Admin-MCP Zugriffsschutz" if is_de else "Admin-MCP Access Control"
    fields, values = form_fields(_serialize(schema), options, names, helps)
    return {
        "id": sid,
        "title": title,
        "description": description,
        "fields": fields,
        "values": values,
    }


async def _apply_section(
    hass: HomeAssistant,
    options: dict[str, Any],
    sid: str,
    values: dict[str, Any],
) -> tuple[dict[str, Any], dict[str, str]]:
    """Validate and merge one settings section (mirrors fork options.py logic)."""
    new = dict(options)

    if sid == "provider":
        base_url = str(values.get(CONF_BASE_URL, "")).strip().rstrip("/")
        model = str(values.get(CONF_MODEL, "")).strip()
        if not valid_url(base_url):
            return options, {CONF_BASE_URL: ERROR_INVALID_URL}
        if not model:
            return options, {CONF_MODEL: ERROR_MODEL_REQUIRED}
        api_key = options.get(CONF_API_KEY)
        if CONF_API_KEY in values:
            raw_key = str(values[CONF_API_KEY]).strip()
            api_key = raw_key or None
        from ..providers.openai_compat import (  # noqa: PLC0415
            async_show_model,
            model_capabilities,
        )

        show = await async_show_model(base_url, model, api_key=api_key)
        caps = model_capabilities(show)
        if caps is not None and "tools" not in caps:
            return options, {CONF_MODEL: ERROR_MODEL_NO_TOOLS}
        new[CONF_BASE_URL] = base_url
        new[CONF_MODEL] = model
        if api_key:
            new[CONF_API_KEY] = api_key
        else:
            new.pop(CONF_API_KEY, None)
        return new, {}

    if sid == "llm_settings":
        if values.get(CONF_CONTEXT_WINDOW) or values.get(CONF_ENABLE_THINKING):
            from ..providers.openai_compat import (  # noqa: PLC0415
                async_show_model,
                model_capabilities,
                model_context_length,
                model_limit_errors,
            )

            show = await async_show_model(
                str(options.get(CONF_BASE_URL, "")),
                str(options.get(CONF_MODEL, "")),
                api_key=options.get(CONF_API_KEY),
            )
            errors = model_limit_errors(
                values,
                model_capabilities(show),
                model_context_length(show),
            )
            if errors:
                return options, errors
        for key in (CONF_CONTEXT_WINDOW, CONF_RESPONSE_TIMEOUT):
            if key in values:
                values[key] = int(values[key])
        if CONF_MAX_TOKENS in values and values[CONF_MAX_TOKENS] is not None:
            values[CONF_MAX_TOKENS] = int(values[CONF_MAX_TOKENS])
        else:
            new.pop(CONF_MAX_TOKENS, None)
            values.pop(CONF_MAX_TOKENS, None)
        for key in (CONF_TEMPERATURE, CONF_TOP_P):
            if key in values and values[key] is not None:
                values[key] = float(values[key])
            else:
                new.pop(key, None)
                values.pop(key, None)
        if CONF_KEEP_ALIVE in values:
            values[CONF_KEEP_ALIVE] = str(values.get(CONF_KEEP_ALIVE, "")).strip()
        new.update(values)
        return new, {}

    if sid == "vision_audio":
        if CONF_FEEDBACK_LOOP_DEVICES not in values:
            new.pop(CONF_FEEDBACK_LOOP_DEVICES, None)
        new.update(values)
        new[CONF_AUTO_DUCKING] = bool(values.get(CONF_AUTO_DUCKING, False))
        new[CONF_CAMERA_VISION_ENABLED] = bool(values.get(CONF_CAMERA_VISION_ENABLED, False))
        new[CONF_AUDIO_INPUT_ENABLED] = bool(values.get(CONF_AUDIO_INPUT_ENABLED, False))
        new[CONF_TIMER_ANNOUNCE_CHIME] = str(
            values.get(CONF_TIMER_ANNOUNCE_CHIME, "") or ""
        ).strip()
        hass.data.setdefault(DOMAIN, {})["auto_ducking"] = new[CONF_AUTO_DUCKING]
        return new, {}

    if sid == "system_fallback":
        if CONF_MAX_TOOL_ITERATIONS in values:
            values[CONF_MAX_TOOL_ITERATIONS] = int(values[CONF_MAX_TOOL_ITERATIONS])
        if CONF_WORKER_STATUS_ENTITY not in values:
            values[CONF_WORKER_STATUS_ENTITY] = None
        if CONF_LOCATION_ENTITY not in values:
            new.pop(CONF_LOCATION_ENTITY, None)
        new.update(values)
        return new, {}

    if sid == "web_search":
        backend = values.get(CONF_WEB_SEARCH_BACKEND, DEFAULT_WEB_SEARCH_BACKEND)
        enabled = bool(values.get(CONF_WEB_SEARCH_ENABLED, False))
        if enabled and backend == BACKEND_SEARXNG:
            s_url = str(values.get(CONF_SEARXNG_URL, "")).strip()
            if not valid_url(s_url):
                return options, {CONF_SEARXNG_URL: ERROR_INVALID_URL}
            values[CONF_SEARXNG_URL] = s_url
        if CONF_MAX_RESULTS in values:
            values[CONF_MAX_RESULTS] = int(values[CONF_MAX_RESULTS])
        for secret_k in ("brave_api_key", "tavily_api_key"):
            if secret_k in values:
                raw = str(values[secret_k]).strip()
                if raw:
                    new[secret_k] = raw
                else:
                    new.pop(secret_k, None)
                values.pop(secret_k, None)
        new.update(values)
        return new, {}

    if sid == "memory":
        for key in (CONF_CONVERSATION_MEMORY, CONF_DIARY_DAYS):
            if key in values:
                values[key] = int(values[key])
        values[CONF_EPHEMERAL_FILTER_ENABLED] = bool(
            values.get(CONF_EPHEMERAL_FILTER_ENABLED, False)
        )
        values[CONF_EPHEMERAL_PREFIXES] = str(
            values.get(CONF_EPHEMERAL_PREFIXES, DEFAULT_EPHEMERAL_PREFIXES)
        ).strip()
        new.update(values)
        return new, {}

    if sid == "tools":
        if (
            values.get("tool_todo_injector")
            and hass.states.get("todo.ai_plugin_injektor") is None
        ):
            try:
                flow = await hass.config_entries.flow.async_init(
                    "local_todo",
                    context={"source": config_entries.SOURCE_USER},
                )
                if flow.get("type") == "form":
                    field_name = "todo_list_name"
                    data_schema = flow.get("data_schema")
                    if data_schema is not None and hasattr(data_schema, "schema"):
                        for key in data_schema.schema:
                            if hasattr(key, "schema"):
                                field_name = str(key.schema)
                                break
                    await hass.config_entries.flow.async_configure(
                        flow["flow_id"],
                        {field_name: "AI Plugin - Injektor"},
                    )
            except Exception:  # noqa: BLE001
                _LOGGER.warning("AI Studio: could not auto-create local_todo list", exc_info=True)
                return options, {"tool_todo_injector": "todo_injector_unavailable"}
        new.update(values)
        return new, {}

    if sid == "admin_mcp":
        new[CONF_ADMIN_MCP_ENABLED] = bool(
            values.get(CONF_ADMIN_MCP_ENABLED, DEFAULT_ADMIN_MCP_ENABLED)
        )
        admin_person = values.get(CONF_ADMIN_PERSON)
        if admin_person:
            new[CONF_ADMIN_PERSON] = str(admin_person).strip()
        else:
            new.pop(CONF_ADMIN_PERSON, None)
        return new, {}

    if sid == "voice":
        new.update(values)
        return new, {}

    if sid == "ai_core":
        enabled = bool(values.get(CONF_AI_CORE_ENABLED, False))
        url = str(values.get(CONF_AI_CORE_URL, "")).strip().rstrip("/")
        if enabled and not valid_url(url):
            return options, {CONF_AI_CORE_URL: ERROR_INVALID_URL}
        new[CONF_AI_CORE_ENABLED] = enabled
        if url:
            new[CONF_AI_CORE_URL] = url
        new[CONF_AI_CORE_API_PREFIX] = normalize_api_prefix(
            values.get(CONF_AI_CORE_API_PREFIX, DEFAULT_AI_CORE_API_PREFIX)
        )
        new[CONF_AI_CORE_WOL_MAC] = str(values.get(CONF_AI_CORE_WOL_MAC, "")).strip()
        if CONF_AI_CORE_API_KEY in values:
            raw = str(values[CONF_AI_CORE_API_KEY]).strip()
            if raw:
                new[CONF_AI_CORE_API_KEY] = raw
            else:
                new.pop(CONF_AI_CORE_API_KEY, None)
        return new, {}

    return options, {"base": "unknown_section"}


def _error_text(labels: dict[str, str], code: str) -> str:
    return labels.get(f"component.{DOMAIN}.options.error.{code}") or code.replace("_", " ")


async def _ollama_loaded_direct(base_url: str, model: str) -> dict[str, Any] | None:
    import aiohttp  # noqa: PLC0415

    root = base_url.rstrip("/")
    if root.endswith("/v1"):
        root = root[:-3]
    try:
        async with aiohttp.ClientSession() as session:
            async with session.get(
                f"{root}/api/ps", timeout=aiohttp.ClientTimeout(total=4)
            ) as resp:
                if resp.status != 200:
                    return None
                data = await resp.json(content_type=None)
    except (aiohttp.ClientError, TimeoutError, ValueError):
        return None
    models = data.get("models") if isinstance(data, dict) else None
    if not isinstance(models, list):
        return None
    mine = next((m for m in models if m.get("name") == model or m.get("model") == model), None)
    out: dict[str, Any] = {"loaded": mine is not None, "others": len(models) - (1 if mine else 0)}
    if mine:
        size = int(mine.get("size") or 0)
        vram = int(mine.get("size_vram") or 0)
        out.update(
            {
                "size_gb": round(size / 1e9, 1),
                "gpu_pct": round(100 * vram / size) if size else None,
                "context": mine.get("context_length"),
                "until": mine.get("expires_at"),
            }
        )
    return out


async def _ollama_loaded_via_core(
    hass: HomeAssistant, options: dict[str, Any], model: str
) -> dict[str, Any] | None:
    """When AI Core is configured, read Ollama VRAM telemetry through AI Core."""
    cfg = core_settings(options)
    if not cfg["enabled"]:
        return None
    try:
        snap = await async_core_request(hass, options, "GET", "/status", timeout_s=3.5)
    except AICoreError:
        return None
    ol = snap.get("ollama") or {}
    if not ol.get("reachable"):
        return None
    models = ol.get("loaded_models") or []
    target = (model or "").strip().lower()
    mine = next(
        (
            m
            for m in models
            if (m.get("name") or "").lower() == target
            or (m.get("name") or "").lower().startswith(f"{target}:")
        ),
        None,
    )
    out: dict[str, Any] = {
        "loaded": bool(mine or ol.get("active_model_loaded")),
        "others": max(0, len(models) - (1 if mine else 0)),
        "via_core": True,
    }
    if mine:
        size = int(mine.get("size_bytes") or 0)
        vram = int(mine.get("size_vram_bytes") or 0)
        out.update(
            {
                "size_gb": round((vram or size) / (1024**3), 2),
                "gpu_pct": round(100 * vram / size) if size else 100,
                "until": mine.get("expires_at"),
            }
        )
    return out


async def async_model_health(hass: HomeAssistant, entry, refresh: bool = False) -> dict[str, Any]:
    """Check model server reachability & VRAM status (used by binary_sensor & UI)."""
    from datetime import UTC, datetime  # noqa: PLC0415

    from ..providers.openai_compat import async_fetch_models  # noqa: PLC0415

    cached = _health_cache.get(entry.entry_id)
    if cached and not refresh and time.monotonic() - cached[0] < _HEALTH_TTL_S:
        return cached[1]
    started = time.monotonic()
    model = entry.options.get(CONF_MODEL, "")
    base_url = str(entry.options.get(CONF_BASE_URL, ""))
    try:
        models = await async_fetch_models(base_url, entry.options.get(CONF_API_KEY))
        ollama_info = await _ollama_loaded_via_core(hass, dict(entry.options), model)
        if ollama_info is None:
            ollama_info = await _ollama_loaded_direct(base_url, model)
        result = {
            "reachable": True,
            "ms": round((time.monotonic() - started) * 1000),
            "model_listed": model in models if models else None,
            "models": len(models),
            "ollama": ollama_info,
        }
    except Exception as exc:  # noqa: BLE001
        result = {"reachable": False, "error": str(exc)[:200]}
    history = _health_history.setdefault(entry.entry_id, [])
    history.append(
        {
            "time": datetime.now(UTC).isoformat(),
            "ok": result["reachable"],
            "ms": result.get("ms"),
        }
    )
    del history[:-_HISTORY]
    result["history"] = list(history)
    _health_cache[entry.entry_id] = (time.monotonic(), result)
    return result


# ── AI Plugin commands ───────────────────────────────────────────────────────


@websocket_api.websocket_command({vol.Required("type"): "ai_plugin/entries"})
@websocket_api.require_admin
@callback
def ws_entries(hass, connection, msg):
    loaded = hass.data.get(DOMAIN, {})
    connection.send_result(
        msg["id"],
        [
            {
                "entry_id": e.entry_id,
                "title": e.title,
                "model": e.options.get(CONF_MODEL),
                "loaded": isinstance(loaded.get(e.entry_id), dict),
            }
            for e in hass.config_entries.async_entries(DOMAIN)
        ],
    )


@websocket_api.websocket_command(
    {
        vol.Required("type"): "ai_plugin/status",
        vol.Optional("refresh"): bool,
        **_ENTRY,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_status(hass, connection, msg):
    entry, data = _need_entry(hass, connection, msg)
    if entry is None:
        return
    from homeassistant.loader import async_get_integration  # noqa: PLC0415

    from ..const import features_off  # noqa: PLC0415

    integration = await async_get_integration(hass, DOMAIN)
    activity = data.get("activity")
    act = activity.as_dict() if activity is not None else {}
    for turn in act.get("turns", []):
        turn["device_name"] = _device_name(hass, turn.get("device"))
    entity = data.get("conversation_entity")
    down_until = float(getattr(entity, "_backend_down_until", 0.0) or 0.0)
    mcp = data.get("mcp")
    servers = _safe_mcp_status(mcp)
    voice = data.get("voice_id")
    diary = data.get("diary")
    scheduler = data.get("scheduler")
    url = str(entry.options.get(CONF_BASE_URL, ""))
    core_cfg = core_settings(dict(entry.options))

    connection.send_result(
        msg["id"],
        {
            "entry_id": entry.entry_id,
            "title": entry.title,
            "version": str(getattr(integration, "version", "") or ""),
            "model": entry.options.get(CONF_MODEL),
            "server": urlparse(url).netloc or url,
            "health": await async_model_health(hass, entry, bool(msg.get("refresh"))),
            "offline_fallback": entry.options.get(
                CONF_OFFLINE_FALLBACK, DEFAULT_OFFLINE_FALLBACK
            ),
            "offline_for_s": max(0, round(down_until - time.monotonic())),
            "features_off": sorted(features_off(entry.options)),
            "features": sorted(FEATURE_TOOLS),
            "tools_builtin": _safe_mcp_builtin_count(mcp),
            "mcp": {
                "total": len(servers),
                "connected": sum(
                    1 for s in servers if s.get("state") in ("connected", "builtin")
                ),
                "tools": sum(int(s.get("tools") or 0) for s in servers),
            },
            "memory_on": data.get("memory") is not None,
            "voice": {
                "enabled": bool(getattr(voice, "enabled", False)),
                "people": (
                    len(voice.profile_summary())
                    if voice is not None and hasattr(voice, "profile_summary")
                    else 0
                ),
                "error": getattr(voice, "last_error", None),
            },
            "diary_notes": (
                len(diary.entries())
                if diary is not None and hasattr(diary, "entries")
                else 0
            ),
            "scheduled": (
                len(scheduler.jobs())
                if scheduler is not None and hasattr(scheduler, "jobs")
                else 0
            ),
            "activity": act,
            "ai_core": {
                "enabled": core_cfg["enabled"],
                "url": core_cfg["url"],
                "api_prefix": core_cfg["api_prefix"],
                "key_set": bool(core_cfg["api_key"]),
                "wol_mac": core_cfg["wol_mac"],
            },
        },
    )


@websocket_api.websocket_command(
    {
        vol.Required("type"): "ai_plugin/settings",
        vol.Optional("language"): str,
        **_ENTRY,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_settings(hass, connection, msg):
    entry, _data = _need_entry(hass, connection, msg)
    if entry is None:
        return
    options = dict(entry.options)
    lang = msg.get("language")
    is_de = _is_german(hass, lang)
    labels = await _labels(hass, lang)
    sec_defs = await _sections(hass, options, is_de)
    sections = [
        await _section_payload(hass, options, labels, sid, steps, schema, is_de)
        for sid, steps, schema in sec_defs
    ]
    connection.send_result(msg["id"], {"sections": sections})


@websocket_api.websocket_command(
    {
        vol.Required("type"): "ai_plugin/settings/save",
        vol.Required("section"): str,
        vol.Required("values"): dict,
        vol.Optional("language"): str,
        **_ENTRY,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_settings_save(hass, connection, msg):
    entry, _data = _need_entry(hass, connection, msg)
    if entry is None:
        return
    options = dict(entry.options)
    lang = msg.get("language")
    is_de = _is_german(hass, lang)
    labels = await _labels(hass, lang)
    sec_defs = await _sections(hass, options, is_de)
    schema = next((s for sid, _st, s in sec_defs if sid == msg["section"]), None)
    if schema is None:
        connection.send_error(msg["id"], "unknown_section", msg["section"])
        return

    values = clean_values(msg["values"])
    secrets = {k: v for k, v in values.items() if k in SECRET_FIELDS}
    try:
        checked = schema({k: v for k, v in values.items() if k not in SECRET_FIELDS})
    except vol.Invalid as exc:
        field = str(exc.path[0]) if exc.path else "base"
        connection.send_result(msg["id"], {"saved": False, "errors": {field: str(exc.msg)}})
        return

    checked = {k: v for k, v in checked.items() if k not in SECRET_FIELDS}
    checked.update({k: str(v) for k, v in secrets.items()})
    new, errors = await _apply_section(hass, options, msg["section"], checked)
    if errors:
        connection.send_result(
            msg["id"],
            {
                "saved": False,
                "errors": {k: _error_text(labels, v) for k, v in errors.items()},
            },
        )
        return

    changed = new != options
    if changed:
        _health_cache.pop(entry.entry_id, None)
        hass.config_entries.async_update_entry(entry, options=new)
    connection.send_result(msg["id"], {"saved": True, "changed": changed})


@websocket_api.websocket_command(
    {
        vol.Required("type"): "ai_plugin/models",
        vol.Optional("base_url"): str,
        vol.Optional("api_key"): str,
        **_ENTRY,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_models(hass, connection, msg):
    from ..providers.openai_compat import async_fetch_models  # noqa: PLC0415

    entry, _data = _loaded(hass, msg.get("entry_id"))
    options = dict(entry.options) if entry is not None else {}
    base_url = (msg.get("base_url") or options.get(CONF_BASE_URL) or "").strip().rstrip("/")
    api_key = msg.get("api_key") or options.get(CONF_API_KEY)
    try:
        models = await async_fetch_models(base_url, api_key)
    except Exception as exc:  # noqa: BLE001
        connection.send_result(msg["id"], {"models": [], "error": str(exc)[:200]})
        return
    connection.send_result(msg["id"], {"models": sorted(models)})


# ── MCP servers ──────────────────────────────────────────────────────────────


def _presets() -> dict[str, dict[str, Any]]:
    from ..config_flow.mcp_steps import MCPServerStepsMixin  # noqa: PLC0415

    return MCPServerStepsMixin._STDIO_PRESETS  # noqa: SLF001


@websocket_api.websocket_command({vol.Required("type"): "ai_plugin/mcp", **_ENTRY})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_mcp(hass, connection, msg):
    entry, data = _need_entry(hass, connection, msg)
    if entry is None:
        return
    from .. import _own_hosts  # noqa: PLC0415
    from ..tools.mcp_client import is_own_ha_mcp  # noqa: PLC0415

    configs = list(entry.options.get(CONF_MCP_SERVERS, []))
    status = _safe_mcp_status(data.get("mcp"))
    own = _own_hosts(hass)
    servers = mask_servers(configs)
    for i, server in enumerate(servers):
        server["status"] = status[i] if i < len(status) else {"state": "off", "tools": 0}
        server["own_ha"] = is_own_ha_mcp(configs[i], own)
    connection.send_result(
        msg["id"],
        {
            "servers": servers,
            "builtin_tools": _safe_mcp_builtin_count(data.get("mcp")),
            "presets": [
                {
                    "key": key,
                    "label": p["label"],
                    "command": p["command"],
                    "needs_value": "args_template" in p,
                    "value_label": p.get("config_label"),
                    "placeholder": p.get("config_placeholder"),
                }
                for key, p in _presets().items()
            ],
        },
    )


@websocket_api.websocket_command(
    {
        vol.Required("type"): "ai_plugin/mcp/preset",
        vol.Required("key"): str,
        vol.Optional("value"): str,
    }
)
@websocket_api.require_admin
@callback
def ws_mcp_preset(hass, connection, msg):
    preset = _presets().get(msg["key"])
    server = preset_server(preset, msg.get("value")) if preset else None
    if server is None:
        connection.send_error(msg["id"], "value_required", "This server needs a value.")
        return
    connection.send_result(msg["id"], mask_servers([server])[0] | {"index": None})


@websocket_api.websocket_command(
    {
        vol.Required("type"): "ai_plugin/mcp/save",
        vol.Required("servers"): list,
        **_ENTRY,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_mcp_save(hass, connection, msg):
    entry, _data = _need_entry(hass, connection, msg)
    if entry is None:
        return
    old = list(entry.options.get(CONF_MCP_SERVERS, []))
    servers, errors = merge_servers(old, msg["servers"])
    if errors:
        connection.send_result(msg["id"], {"saved": False, "errors": errors})
        return
    if servers != old:
        hass.config_entries.async_update_entry(
            entry, options={**entry.options, CONF_MCP_SERVERS: servers}
        )
    connection.send_result(msg["id"], {"saved": True, "changed": servers != old})


# ── Voice recognition ────────────────────────────────────────────────────────


def _satellites_safe(hass: HomeAssistant) -> dict[str, tuple[str, str]]:
    try:
        from ..config_flow.voice_id_steps import satellites  # noqa: PLC0415

        return satellites(hass)
    except Exception:  # noqa: BLE001
        from homeassistant.helpers import device_registry as dr, entity_registry as er  # noqa: PLC0415

        out: dict[str, tuple[str, str]] = {}
        devs = dr.async_get(hass)
        for ent in er.async_get(hass).entities.values():
            if ent.entity_id.startswith("assist_satellite.") and ent.device_id:
                dev = devs.async_get(ent.device_id)
                name = (dev.name_by_user or dev.name) if dev else ent.entity_id
                out[ent.device_id] = (ent.entity_id, name or ent.entity_id)
        return out


@websocket_api.websocket_command({vol.Required("type"): "ai_plugin/voice", **_ENTRY})
@websocket_api.require_admin
@callback
def ws_voice(hass, connection, msg):
    entry, data = _need_entry(hass, connection, msg)
    if entry is None:
        return
    mgr = data.get("voice_id")
    if mgr is None:
        connection.send_error(msg["id"], "no_voice", "Voice recognition is not set up.")
        return

    rooms: dict[str, str] = {}
    try:
        from ..config_flow.voice_id_steps import mic_group_rooms  # noqa: PLC0415

        rooms = mic_group_rooms(hass, mgr)
    except Exception:  # noqa: BLE001
        pass

    persons = mgr.persons() if hasattr(mgr, "persons") else {}
    summary = mgr.profile_summary() if hasattr(mgr, "profile_summary") else {}
    people = []
    for pid, person in sorted(persons.items(), key=lambda kv: str(kv[1].get("name"))):
        counts = summary.get(pid, {})
        people.append(
            {
                "id": pid,
                "name": person.get("name") or pid,
                "samples": sum(counts.values()),
                "rooms": [
                    {"room": rooms.get(g, g or "?"), "samples": n}
                    for g, n in sorted(counts.items())
                ],
            }
        )
    covered = {g for c in summary.values() for g in c}
    pending: list[str] = []
    if getattr(mgr, "enabled", False):
        try:
            from ..voice_id import pipelines  # noqa: PLC0415

            if hasattr(pipelines, "unwrapped_pipelines"):
                pending = list(pipelines.unwrapped_pipelines(hass, entry))
        except Exception:  # noqa: BLE001
            pass

    sats = _satellites_safe(hass)
    connection.send_result(
        msg["id"],
        {
            "enabled": bool(getattr(mgr, "enabled", False)),
            "people": people,
            "satellites": [
                {"device_id": did, "name": name}
                for did, (_eid, name) in sorted(sats.items(), key=lambda kv: kv[1][1])
            ],
            "rooms_without_samples": sorted(rooms[g] for g in set(rooms) - covered) if summary else [],
            "pipelines_pending": pending,
            "error": getattr(mgr, "last_error", None),
        },
    )


@websocket_api.websocket_command(
    {
        vol.Required("type"): "ai_plugin/voice/enroll",
        vol.Required("person"): str,
        vol.Required("satellite"): str,
        **_ENTRY,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_voice_enroll(hass, connection, msg):
    entry, data = _need_entry(hass, connection, msg)
    if entry is None:
        return
    mgr = data.get("voice_id")
    sats = _satellites_safe(hass)
    if mgr is None or not mgr.enabled:
        connection.send_error(msg["id"], "disabled", "Turn voice recognition on first.")
        return
    if msg["satellite"] not in sats or msg["person"] not in mgr.persons():
        connection.send_error(msg["id"], "unknown", "Unknown person or satellite.")
        return
    entity_id, name = sats[msg["satellite"]]
    fallback = (hass.config.language or "en").split("-")[0].lower()
    try:
        await mgr.async_start_on_satellite(msg["satellite"], entity_id, msg["person"], fallback)
        connection.send_result(msg["id"], {"mode": "started", "satellite": name})
    except Exception:  # noqa: BLE001
        _LOGGER.warning("AI Studio voice ID: could not start satellite", exc_info=True)
        mgr.arm_enrollment(msg["satellite"], msg["person"], fallback)
        connection.send_result(msg["id"], {"mode": "armed", "satellite": name})


@websocket_api.websocket_command(
    {
        vol.Required("type"): "ai_plugin/voice/delete",
        vol.Required("person"): str,
        **_ENTRY,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_voice_delete(hass, connection, msg):
    entry, data = _need_entry(hass, connection, msg)
    if entry is None:
        return
    await data["voice_id"].async_delete_profile(msg["person"])
    connection.send_result(msg["id"], {"deleted": True})


# ── AI Plugin Memory, diary, scheduled ───────────────────────────────────────


def _memory_files(config_dir: str) -> list[tuple[str, list[str]]]:
    from ..tools.memory import _FILE_PREFIX, MemoryTool  # noqa: PLC0415

    out = []
    for name in sorted(os.listdir(config_dir)):
        if name.startswith(_FILE_PREFIX) and name.endswith(".json"):
            key = name[len(_FILE_PREFIX) : -5]
            out.append((key, MemoryTool._load(os.path.join(config_dir, name))))  # noqa: SLF001
    return out


async def _users(hass: HomeAssistant) -> dict[str, str]:
    return {u.id: u.name for u in await hass.auth.async_get_users() if u.name}


def _persons(hass: HomeAssistant) -> dict[str, dict[str, Any]]:
    return {
        s.entity_id: {
            "name": s.attributes.get("friendly_name") or s.entity_id,
            "user_id": s.attributes.get("user_id"),
        }
        for s in hass.states.async_all("person")
    }


def _memory_owners(persons, users, existing: list[str]) -> list[dict[str, str]]:
    keys: dict[str, str] = {}
    for pid, info in persons.items():
        key = str(info["user_id"]) if info.get("user_id") else "person_" + pid.split(".", 1)[-1]
        keys[key] = str(info.get("name") or pid)
    for key in existing:
        keys.setdefault(key, memory_owner(key, persons, users))
    return [{"key": k, "owner": v} for k, v in sorted(keys.items(), key=lambda kv: kv[1].lower())]


@websocket_api.websocket_command({vol.Required("type"): "ai_plugin/memory", **_ENTRY})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_memory(hass, connection, msg):
    entry, data = _need_entry(hass, connection, msg)
    if entry is None:
        return
    files = await hass.async_add_executor_job(_memory_files, hass.config.config_dir)
    persons, users = _persons(hass), await _users(hass)
    diary = data.get("diary")
    notes = sorted(
        diary.entries() if diary is not None and hasattr(diary, "entries") else [],
        key=lambda e: e.get("time", ""),
        reverse=True,
    )
    scheduler = data.get("scheduler")
    jobs = sorted(
        scheduler.jobs() if scheduler is not None and hasattr(scheduler, "jobs") else [],
        key=lambda j: j.due,
    )
    connection.send_result(
        msg["id"],
        {
            "memory_on": data.get("memory") is not None,
            "facts": [
                {"key": key, "owner": memory_owner(key, persons, users), "facts": facts}
                for key, facts in files
            ],
            "owners": _memory_owners(persons, users, [k for k, _f in files]),
            "diary": [
                {
                    "id": n.get("id"),
                    "time": n.get("time"),
                    "owner": n.get("owner_name")
                    or ("Unrecognised voices" if not n.get("owner") else n.get("owner")),
                    "text": n.get("text"),
                }
                for n in notes
            ],
            "scheduled": [
                {
                    "id": j.id,
                    "kind": j.kind,
                    "due": j.due.isoformat(),
                    "text": j.text,
                    "repeat": j.repeat,
                    "device": _device_name(hass, j.device_id),
                    "person": (persons.get(j.person_id) or {}).get("name")
                    if j.person_id
                    else None,
                }
                for j in jobs
            ],
        },
    )


def _change_fact(config_dir: str, key: str, index, expected, new) -> bool:
    from ..tools.memory import MemoryTool, _memory_path  # noqa: PLC0415

    if not valid_memory_key(key):
        return False
    path = _memory_path(config_dir, key)
    facts = edit_facts(MemoryTool._load(path), index, expected, new)  # noqa: SLF001
    if facts is None:
        return False
    MemoryTool._save(path, facts)  # noqa: SLF001
    return True


@websocket_api.websocket_command(
    {
        vol.Required("type"): "ai_plugin/memory/forget",
        vol.Required("key"): str,
        vol.Required("index"): int,
        vol.Required("fact"): str,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_memory_forget(hass, connection, msg):
    ok = await hass.async_add_executor_job(
        _change_fact, hass.config.config_dir, msg["key"], msg["index"], msg["fact"], None
    )
    connection.send_result(msg["id"], {"deleted": ok})


@websocket_api.websocket_command(
    {
        vol.Required("type"): "ai_plugin/memory/edit",
        vol.Required("key"): str,
        vol.Optional("index"): int,
        vol.Optional("fact"): str,
        vol.Required("new"): str,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_memory_edit(hass, connection, msg):
    ok = await hass.async_add_executor_job(
        _change_fact,
        hass.config.config_dir,
        msg["key"],
        msg.get("index"),
        msg.get("fact"),
        msg["new"],
    )
    connection.send_result(msg["id"], {"saved": ok})


@websocket_api.websocket_command(
    {
        vol.Required("type"): "ai_plugin/diary/delete",
        vol.Required("note"): str,
        **_ENTRY,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_diary_delete(hass, connection, msg):
    entry, data = _need_entry(hass, connection, msg)
    if entry is None:
        return
    diary = data.get("diary")
    if diary is None or not hasattr(diary, "async_delete"):
        connection.send_error(msg["id"], "unsupported", "Diary delete not supported in this version.")
        return
    connection.send_result(msg["id"], {"deleted": await diary.async_delete(msg["note"])})


@websocket_api.websocket_command(
    {
        vol.Required("type"): "ai_plugin/diary/edit",
        vol.Required("note"): str,
        vol.Required("text"): str,
        vol.Optional("expected"): str,
        **_ENTRY,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_diary_edit(hass, connection, msg):
    entry, data = _need_entry(hass, connection, msg)
    if entry is None:
        return
    diary = data.get("diary")
    if diary is None or not hasattr(diary, "async_edit"):
        connection.send_error(msg["id"], "unsupported", "Diary edit not supported in this version.")
        return
    ok = await diary.async_edit(msg["note"], msg["text"], msg.get("expected"))
    connection.send_result(msg["id"], {"saved": ok})


@websocket_api.websocket_command(
    {
        vol.Required("type"): "ai_plugin/schedule/cancel",
        vol.Required("job"): str,
        **_ENTRY,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_schedule_cancel(hass, connection, msg):
    entry, data = _need_entry(hass, connection, msg)
    if entry is None:
        return
    scheduler = data["scheduler"]
    jobs = [j for j in scheduler.jobs() if j.id == msg["job"]]
    if jobs:
        await scheduler.async_cancel(jobs)
    connection.send_result(msg["id"], {"deleted": bool(jobs)})


@websocket_api.websocket_command({vol.Required("type"): "ai_plugin/reload", **_ENTRY})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_reload(hass, connection, msg):
    entry, _data = _need_entry(hass, connection, msg)
    if entry is None:
        return
    _health_cache.pop(entry.entry_id, None)
    ok = await hass.config_entries.async_reload(entry.entry_id)
    connection.send_result(msg["id"], {"reloaded": bool(ok)})


# ── AI Core server-side proxy commands (ADMIN_API_KEY stays in HA) ───────────


async def _proxy_core(
    hass: HomeAssistant,
    connection,
    msg: dict[str, Any],
    method: str,
    path: str,
    *,
    json_body: Any = None,
    query: dict[str, Any] | None = None,
    timeout_s: float = 8.0,
) -> dict[str, Any] | None:
    entry, _data = _need_entry(hass, connection, msg)
    if entry is None:
        return None
    cfg = core_settings(dict(entry.options))
    if not cfg["enabled"]:
        connection.send_error(msg["id"], "core_disabled", "AI Core connection is disabled.")
        return None
    try:
        return await async_core_request(
            hass,
            dict(entry.options),
            method,
            path,
            json_body=json_body,
            query=query,
            timeout_s=timeout_s,
        )
    except AICoreError as exc:
        connection.send_error(msg["id"], exc.code, exc.message)
        return None


@websocket_api.websocket_command({vol.Required("type"): "ai_plugin/core/status", **_ENTRY})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_core_status(hass, connection, msg):
    entry, _data = _need_entry(hass, connection, msg)
    if entry is None:
        return
    cfg = core_settings(dict(entry.options))
    if not cfg["enabled"]:
        connection.send_result(
            msg["id"],
            {"enabled": False, "online": False, "wol_mac": cfg["wol_mac"]},
        )
        return
    try:
        data = await async_core_request(hass, dict(entry.options), "GET", "/status", timeout_s=4.5)
        connection.send_result(
            msg["id"],
            {
                "enabled": True,
                "online": True,
                "url": cfg["url"],
                "api_prefix": cfg["api_prefix"],
                "wol_mac": cfg["wol_mac"],
                "data": data,
            },
        )
    except AICoreError as exc:
        connection.send_result(
            msg["id"],
            {
                "enabled": True,
                "online": False,
                "error_code": exc.code,
                "error": exc.message,
                "url": cfg["url"],
                "api_prefix": cfg["api_prefix"],
                "wol_mac": cfg["wol_mac"],
            },
        )


@websocket_api.websocket_command(
    {
        vol.Required("type"): "ai_plugin/core/test",
        vol.Required("url"): str,
        vol.Optional("api_prefix"): str,
        vol.Optional("api_key"): str,
        **_ENTRY,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_core_test(hass, connection, msg):
    """Test any user-chosen AI Core URL / prefix / key before or after saving."""
    entry, _data = _need_entry(hass, connection, msg)
    if entry is None:
        return
    try:
        manifest = await async_core_request(
            hass,
            dict(entry.options),
            "GET",
            "/manifest",
            timeout_s=5.0,
            override_url=msg["url"],
            override_prefix=msg.get("api_prefix"),
            override_key=msg.get("api_key") or None,
        )
        connection.send_result(msg["id"], {"ok": True, "manifest": manifest})
    except AICoreError as exc:
        connection.send_result(msg["id"], {"ok": False, "code": exc.code, "error": exc.message})


@websocket_api.websocket_command({vol.Required("type"): "ai_plugin/core/manifest", **_ENTRY})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_core_manifest(hass, connection, msg):
    data = await _proxy_core(hass, connection, msg, "GET", "/manifest")
    if data is not None:
        connection.send_result(msg["id"], data)


@websocket_api.websocket_command({vol.Required("type"): "ai_plugin/core/config", **_ENTRY})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_core_config(hass, connection, msg):
    data = await _proxy_core(hass, connection, msg, "GET", "/config")
    if data is not None:
        connection.send_result(msg["id"], data)


@websocket_api.websocket_command(
    {
        vol.Required("type"): "ai_plugin/core/config/save",
        vol.Required("patch"): dict,
        **_ENTRY,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_core_config_save(hass, connection, msg):
    data = await _proxy_core(hass, connection, msg, "PATCH", "/config", json_body=msg["patch"])
    if data is not None:
        connection.send_result(msg["id"], data)


@websocket_api.websocket_command({vol.Required("type"): "ai_plugin/core/prompt/reset", **_ENTRY})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_core_prompt_reset(hass, connection, msg):
    data = await _proxy_core(hass, connection, msg, "POST", "/config/reset-prompt")
    if data is not None:
        connection.send_result(msg["id"], data)


@websocket_api.websocket_command({vol.Required("type"): "ai_plugin/core/secrets", **_ENTRY})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_core_secrets(hass, connection, msg):
    data = await _proxy_core(hass, connection, msg, "GET", "/secrets")
    if data is not None:
        connection.send_result(msg["id"], data)


@websocket_api.websocket_command(
    {
        vol.Required("type"): "ai_plugin/core/secrets/set",
        vol.Required("key"): str,
        vol.Required("value"): str,
        **_ENTRY,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_core_secrets_set(hass, connection, msg):
    entry, _data = _need_entry(hass, connection, msg)
    if entry is None:
        return
    data = await _proxy_core(
        hass,
        connection,
        msg,
        "PUT",
        f"/secrets/{msg['key']}",
        json_body={"value": msg["value"]},
    )
    if data is not None:
        if msg["key"] == "ADMIN_API_KEY" and msg["value"].strip():
            hass.config_entries.async_update_entry(
                entry,
                options={**entry.options, CONF_AI_CORE_API_KEY: msg["value"].strip()},
            )
            data["ha_synced"] = True
        connection.send_result(msg["id"], data)


@websocket_api.websocket_command({vol.Required("type"): "ai_plugin/core/secrets/rotate", **_ENTRY})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_core_secrets_rotate(hass, connection, msg):
    entry, _data = _need_entry(hass, connection, msg)
    if entry is None:
        return
    data = await _proxy_core(hass, connection, msg, "POST", "/secrets/rotate-admin-key")
    if data is not None:
        new_key = str(data.get("new_api_key") or "").strip()
        if new_key:
            hass.config_entries.async_update_entry(
                entry,
                options={**entry.options, CONF_AI_CORE_API_KEY: new_key},
            )
            data["ha_synced"] = True
        connection.send_result(msg["id"], data)


@websocket_api.websocket_command({vol.Required("type"): "ai_plugin/core/ollama/models", **_ENTRY})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_core_ollama_models(hass, connection, msg):
    data = await _proxy_core(hass, connection, msg, "GET", "/ollama/models", timeout_s=10.0)
    if data is not None:
        connection.send_result(msg["id"], data)


@websocket_api.websocket_command(
    {
        vol.Required("type"): "ai_plugin/core/ollama/load",
        vol.Optional("model"): str,
        **_ENTRY,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_core_ollama_load(hass, connection, msg):
    body = {"model": msg["model"]} if msg.get("model") else {}
    data = await _proxy_core(
        hass, connection, msg, "POST", "/ollama/load", json_body=body, timeout_s=125.0
    )
    if data is not None:
        connection.send_result(msg["id"], data)


@websocket_api.websocket_command(
    {
        vol.Required("type"): "ai_plugin/core/ollama/unload",
        vol.Optional("model"): str,
        **_ENTRY,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_core_ollama_unload(hass, connection, msg):
    body = {"model": msg["model"]} if msg.get("model") else {}
    data = await _proxy_core(
        hass, connection, msg, "POST", "/ollama/unload", json_body=body, timeout_s=35.0
    )
    if data is not None:
        connection.send_result(msg["id"], data)


@websocket_api.websocket_command({vol.Required("type"): "ai_plugin/core/ollama/engine", **_ENTRY})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_core_ollama_engine(hass, connection, msg):
    data = await _proxy_core(hass, connection, msg, "GET", "/ollama/engine", timeout_s=12.0)
    if data is not None:
        connection.send_result(msg["id"], data)


@websocket_api.websocket_command(
    {
        vol.Required("type"): "ai_plugin/core/ollama/engine/save",
        vol.Required("patch"): dict,
        **_ENTRY,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_core_ollama_engine_save(hass, connection, msg):
    data = await _proxy_core(
        hass,
        connection,
        msg,
        "PATCH",
        "/ollama/engine",
        json_body=msg["patch"],
        timeout_s=90.0,
    )
    if data is not None:
        connection.send_result(msg["id"], data)


@websocket_api.websocket_command({vol.Required("type"): "ai_plugin/core/ollama/restart", **_ENTRY})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_core_ollama_restart(hass, connection, msg):
    data = await _proxy_core(
        hass, connection, msg, "POST", "/ollama/restart", timeout_s=90.0
    )
    if data is not None:
        connection.send_result(msg["id"], data)


@websocket_api.websocket_command(
    {
        vol.Required("type"): "ai_plugin/core/action",
        vol.Required("action"): vol.In(["archive-now", "warmup", "push-ha", "sleep", "wake"]),
        **_ENTRY,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_core_action(hass, connection, msg):
    act = msg["action"]
    timeout = 180.0 if act in ("archive-now", "warmup") else 15.0
    data = await _proxy_core(hass, connection, msg, "POST", f"/actions/{act}", timeout_s=timeout)
    if data is not None:
        connection.send_result(msg["id"], data)


@websocket_api.websocket_command(
    {
        vol.Required("type"): "ai_plugin/core/memory/buffer",
        vol.Optional("q"): str,
        vol.Optional("archived"): str,
        vol.Optional("limit"): int,
        **_ENTRY,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_core_mem_buffer(hass, connection, msg):
    data = await _proxy_core(
        hass,
        connection,
        msg,
        "GET",
        "/memory/buffer",
        query={
            "q": msg.get("q", ""),
            "archived": msg.get("archived", "all"),
            "limit": msg.get("limit", 120),
        },
    )
    if data is not None:
        connection.send_result(msg["id"], data)


@websocket_api.websocket_command(
    {
        vol.Required("type"): "ai_plugin/core/memory/buffer/delete",
        vol.Required("msg_id"): int,
        **_ENTRY,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_core_mem_buffer_delete(hass, connection, msg):
    data = await _proxy_core(hass, connection, msg, "DELETE", f"/memory/buffer/{msg['msg_id']}")
    if data is not None:
        connection.send_result(msg["id"], data)


@websocket_api.websocket_command(
    {
        vol.Required("type"): "ai_plugin/core/memory/buffer/toggle",
        vol.Required("msg_id"): int,
        **_ENTRY,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_core_mem_buffer_toggle(hass, connection, msg):
    data = await _proxy_core(
        hass, connection, msg, "POST", f"/memory/buffer/{msg['msg_id']}/toggle-archived"
    )
    if data is not None:
        connection.send_result(msg["id"], data)


@websocket_api.websocket_command(
    {
        vol.Required("type"): "ai_plugin/core/memory/diary",
        vol.Optional("q"): str,
        vol.Optional("limit"): int,
        **_ENTRY,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_core_mem_diary(hass, connection, msg):
    data = await _proxy_core(
        hass,
        connection,
        msg,
        "GET",
        "/memory/diary",
        query={"q": msg.get("q", ""), "limit": msg.get("limit", 80)},
    )
    if data is not None:
        connection.send_result(msg["id"], data)


@websocket_api.websocket_command(
    {
        vol.Required("type"): "ai_plugin/core/memory/diary/delete",
        vol.Required("doc_id"): str,
        **_ENTRY,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_core_mem_diary_delete(hass, connection, msg):
    data = await _proxy_core(hass, connection, msg, "DELETE", f"/memory/diary/{msg['doc_id']}")
    if data is not None:
        connection.send_result(msg["id"], data)


@websocket_api.websocket_command(
    {
        vol.Required("type"): "ai_plugin/core/memory/graph",
        vol.Optional("q"): str,
        vol.Optional("limit"): int,
        **_ENTRY,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_core_mem_graph(hass, connection, msg):
    data = await _proxy_core(
        hass,
        connection,
        msg,
        "GET",
        "/memory/graph",
        query={"q": msg.get("q", ""), "limit": msg.get("limit", 200)},
    )
    if data is not None:
        connection.send_result(msg["id"], data)


@websocket_api.websocket_command(
    {
        vol.Required("type"): "ai_plugin/core/memory/graph/add",
        vol.Required("subject"): str,
        vol.Required("relationship"): str,
        vol.Required("object"): str,
        **_ENTRY,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_core_mem_graph_add(hass, connection, msg):
    data = await _proxy_core(
        hass,
        connection,
        msg,
        "POST",
        "/memory/graph",
        json_body={
            "subject": msg["subject"],
            "relationship": msg["relationship"],
            "object": msg["object"],
        },
    )
    if data is not None:
        connection.send_result(msg["id"], data)


@websocket_api.websocket_command(
    {
        vol.Required("type"): "ai_plugin/core/memory/graph/delete",
        vol.Required("subject"): str,
        vol.Required("relationship"): str,
        vol.Required("object"): str,
        **_ENTRY,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_core_mem_graph_delete(hass, connection, msg):
    data = await _proxy_core(
        hass,
        connection,
        msg,
        "DELETE",
        "/memory/graph",
        json_body={
            "subject": msg["subject"],
            "relationship": msg["relationship"],
            "object": msg["object"],
        },
    )
    if data is not None:
        connection.send_result(msg["id"], data)


@websocket_api.websocket_command(
    {
        vol.Required("type"): "ai_plugin/core/logs",
        vol.Optional("limit"): int,
        **_ENTRY,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_core_logs(hass, connection, msg):
    data = await _proxy_core(
        hass,
        connection,
        msg,
        "GET",
        "/logs",
        query={"limit": msg.get("limit", 150)},
    )
    if data is not None:
        connection.send_result(msg["id"], data)


@websocket_api.websocket_command({vol.Required("type"): "ai_plugin/core/debug/prompts", **_ENTRY})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_core_debug_prompts(hass, connection, msg):
    data = await _proxy_core(
        hass,
        connection,
        msg,
        "GET",
        "/debug/prompts",
        timeout_s=8.0,
    )
    if data is not None:
        connection.send_result(msg["id"], data)


@websocket_api.websocket_command(
    {
        vol.Required("type"): "ai_plugin/core/debug/prompts/clear",
        **_ENTRY,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_core_debug_prompts_clear(hass, connection, msg):
    data = await _proxy_core(
        hass,
        connection,
        msg,
        "DELETE",
        "/debug/prompts",
        timeout_s=8.0,
    )
    if data is not None:
        connection.send_result(msg["id"], data)


@websocket_api.websocket_command({vol.Required("type"): "ai_plugin/core/wol", **_ENTRY})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_core_wol(hass, connection, msg):
    entry, _data = _need_entry(hass, connection, msg)
    if entry is None:
        return
    mac = core_settings(dict(entry.options))["wol_mac"]
    if not mac:
        connection.send_error(msg["id"], "no_mac", "No Wake-on-LAN MAC address configured.")
        return
    try:
        formatted = await async_send_wol(hass, mac)
        connection.send_result(msg["id"], {"ok": True, "mac": formatted})
    except Exception as exc:  # noqa: BLE001
        connection.send_error(msg["id"], "wol_failed", str(exc))


_COMMANDS = (
    # AI Plugin
    ws_reload,
    ws_entries,
    ws_status,
    ws_settings,
    ws_settings_save,
    ws_models,
    ws_mcp,
    ws_mcp_preset,
    ws_mcp_save,
    ws_voice,
    ws_voice_enroll,
    ws_voice_delete,
    ws_memory,
    ws_memory_forget,
    ws_memory_edit,
    ws_diary_edit,
    ws_diary_delete,
    ws_schedule_cancel,
    # AI Core Bridge
    ws_core_status,
    ws_core_test,
    ws_core_manifest,
    ws_core_config,
    ws_core_config_save,
    ws_core_prompt_reset,
    ws_core_secrets,
    ws_core_secrets_set,
    ws_core_secrets_rotate,
    ws_core_ollama_models,
    ws_core_ollama_load,
    ws_core_ollama_unload,
    ws_core_ollama_engine,
    ws_core_ollama_engine_save,
    ws_core_ollama_restart,
    ws_core_action,
    ws_core_mem_buffer,
    ws_core_mem_buffer_delete,
    ws_core_mem_buffer_toggle,
    ws_core_mem_diary,
    ws_core_mem_diary_delete,
    ws_core_mem_graph,
    ws_core_mem_graph_add,
    ws_core_mem_graph_delete,
    ws_core_logs,
    ws_core_debug_prompts,
    ws_core_debug_prompts_clear,
    ws_core_wol,
)


def async_register_commands(hass: HomeAssistant) -> None:
    for command in _COMMANDS:
        websocket_api.async_register_command(hass, command)