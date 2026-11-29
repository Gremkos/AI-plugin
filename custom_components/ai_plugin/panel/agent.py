"""Persistent Agent/Chat backend for AI Studio.

Stores conversations in Home Assistant's `.storage` (synced across all devices),
authenticates turns with the logged-in HA admin user (so Admin-MCP & speaker
identity work natively without satellite voice-ID or media ducking), supports
multimodal image attachments, live delta streaming, and per-chat memory toggling
via the `[Chat]` ephemeral prefix.
"""

from __future__ import annotations

import asyncio
from datetime import UTC, datetime
import logging
import re
import time
from typing import Any

import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant
from homeassistant.helpers.storage import Store
from homeassistant.util import ulid as ulid_util

from ..const import CONF_MODEL, DOMAIN

_LOGGER = logging.getLogger(__name__)

_STORAGE_VERSION = 1
_STORAGE_KEY = f"{DOMAIN}_agent_chats"
_STORE_DATA_KEY = "_agent_store"
_MAX_CHATS = 50
_MAX_MESSAGES = 200
_CHAT_PREFIX_RE = re.compile(r"^\s*\[chat\]\s*:?\s*", re.IGNORECASE)


def _now_iso() -> str:
    return datetime.now(UTC).isoformat()


def _clean_b64(raw: str) -> str:
    data = str(raw or "").strip()
    if "," in data and data.lower().startswith("data:"):
        return data.split(",", 1)[1].strip()
    return data


def _strip_chat_tag(text: str) -> str:
    cleaned = _CHAT_PREFIX_RE.sub("", text or "", count=1)
    return cleaned if cleaned else (text or "")


def _auto_title(text: str, has_images: bool) -> str:
    clean = " ".join((text or "").split())
    if not clean:
        return "Bildanalyse" if has_images else "Neuer Chat"
    return clean if len(clean) <= 46 else clean[:45].rstrip() + "…"


class AgentChatStore:
    """Async persistent store for Agent chat histories in HA `.storage`."""

    def __init__(self, hass: HomeAssistant) -> None:
        self._store: Store[dict[str, Any]] = Store(
            hass, _STORAGE_VERSION, _STORAGE_KEY
        )
        self._lock = asyncio.Lock()
        self._loaded = False
        self._chats: list[dict[str, Any]] = []

    async def _ensure_loaded(self) -> None:
        if self._loaded:
            return
        data = await self._store.async_load()
        if isinstance(data, dict) and isinstance(data.get("chats"), list):
            self._chats = data["chats"]
        else:
            self._chats = []
        self._loaded = True

    async def _save(self) -> None:
        self._chats.sort(key=lambda c: c.get("updated_at", ""), reverse=True)
        if len(self._chats) > _MAX_CHATS:
            del self._chats[_MAX_CHATS:]
        await self._store.async_save({"chats": self._chats})

    @staticmethod
    def _summary(chat: dict[str, Any]) -> dict[str, Any]:
        msgs = chat.get("messages") or []
        return {
            "id": chat["id"],
            "title": chat.get("title") or "Neuer Chat",
            "entry_id": chat.get("entry_id"),
            "memory": bool(chat.get("memory", True)),
            "created_at": chat.get("created_at"),
            "updated_at": chat.get("updated_at"),
            "count": len(msgs),
        }

    def _find(self, chat_id: str) -> dict[str, Any] | None:
        return next((c for c in self._chats if c.get("id") == chat_id), None)

    async def async_list(self) -> list[dict[str, Any]]:
        async with self._lock:
            await self._ensure_loaded()
            return [self._summary(c) for c in self._chats]

    async def async_get(self, chat_id: str) -> dict[str, Any] | None:
        async with self._lock:
            await self._ensure_loaded()
            chat = self._find(chat_id)
            return dict(chat) if chat is not None else None

    async def async_create(
        self,
        *,
        entry_id: str | None = None,
        memory: bool = True,
        title: str = "",
    ) -> dict[str, Any]:
        async with self._lock:
            await self._ensure_loaded()
            now = _now_iso()
            chat: dict[str, Any] = {
                "id": ulid_util.ulid_now(),
                "title": title.strip() or "Neuer Chat",
                "auto_titled": not bool(title.strip()),
                "entry_id": entry_id,
                "memory": bool(memory),
                "created_at": now,
                "updated_at": now,
                "messages": [],
            }
            self._chats.insert(0, chat)
            await self._save()
            return dict(chat)

    async def async_update(
        self,
        chat_id: str,
        *,
        title: str | None = None,
        memory: bool | None = None,
        entry_id: str | None = None,
    ) -> dict[str, Any] | None:
        async with self._lock:
            await self._ensure_loaded()
            chat = self._find(chat_id)
            if chat is None:
                return None
            if title is not None and title.strip():
                chat["title"] = title.strip()[:80]
                chat["auto_titled"] = False
            if memory is not None:
                chat["memory"] = bool(memory)
            if entry_id is not None:
                chat["entry_id"] = entry_id
            chat["updated_at"] = _now_iso()
            await self._save()
            return self._summary(chat)

    async def async_delete(self, chat_id: str) -> bool:
        async with self._lock:
            await self._ensure_loaded()
            before = len(self._chats)
            self._chats = [c for c in self._chats if c.get("id") != chat_id]
            if len(self._chats) == before:
                return False
            await self._save()
            return True

    async def async_append_message(
        self,
        chat_id: str,
        message: dict[str, Any],
        *,
        entry_id: str | None = None,
        memory: bool | None = None,
    ) -> dict[str, Any] | None:
        async with self._lock:
            await self._ensure_loaded()
            chat = self._find(chat_id)
            if chat is None:
                return None
            msgs: list[dict[str, Any]] = chat.setdefault("messages", [])
            msgs.append(message)
            if len(msgs) > _MAX_MESSAGES:
                del msgs[:-_MAX_MESSAGES]
            if (
                message.get("role") == "user"
                and (chat.get("auto_titled", True) or chat.get("title") in ("Neuer Chat", "New Chat", ""))
                and len(msgs) <= 2
            ):
                chat["title"] = _auto_title(
                    str(message.get("text") or ""),
                    bool(message.get("images")),
                )
                chat["auto_titled"] = False
            if entry_id is not None:
                chat["entry_id"] = entry_id
            if memory is not None:
                chat["memory"] = bool(memory)
            chat["updated_at"] = _now_iso()
            await self._save()
            return self._summary(chat)


def _get_store(hass: HomeAssistant) -> AgentChatStore:
    domain_data = hass.data.setdefault(DOMAIN, {})
    store = domain_data.get(_STORE_DATA_KEY)
    if not isinstance(store, AgentChatStore):
        store = AgentChatStore(hass)
        domain_data[_STORE_DATA_KEY] = store
    return store


def _loaded_entry(hass: HomeAssistant, entry_id: str | None):
    data = hass.data.get(DOMAIN, {})
    for entry in hass.config_entries.async_entries(DOMAIN):
        if entry_id and entry.entry_id != entry_id:
            continue
        if isinstance(data.get(entry.entry_id), dict):
            return entry, data[entry.entry_id]
    return None, None


# ── WebSocket commands ───────────────────────────────────────────────────────


@websocket_api.websocket_command({vol.Required("type"): "ai_plugin/agent/list"})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_agent_list(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    chats = await _get_store(hass).async_list()
    connection.send_result(msg["id"], {"chats": chats})


@websocket_api.websocket_command(
    {
        vol.Required("type"): "ai_plugin/agent/get",
        vol.Required("chat_id"): str,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_agent_get(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    chat = await _get_store(hass).async_get(msg["chat_id"])
    if chat is None:
        connection.send_error(msg["id"], "not_found", "Chat not found.")
        return
    connection.send_result(msg["id"], {"chat": chat})


@websocket_api.websocket_command(
    {
        vol.Required("type"): "ai_plugin/agent/create",
        vol.Optional("entry_id"): str,
        vol.Optional("memory", default=True): bool,
        vol.Optional("title", default=""): str,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_agent_create(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    chat = await _get_store(hass).async_create(
        entry_id=msg.get("entry_id"),
        memory=bool(msg.get("memory", True)),
        title=str(msg.get("title") or ""),
    )
    connection.send_result(msg["id"], {"chat": chat})


@websocket_api.websocket_command(
    {
        vol.Required("type"): "ai_plugin/agent/update",
        vol.Required("chat_id"): str,
        vol.Optional("title"): str,
        vol.Optional("memory"): bool,
        vol.Optional("entry_id"): str,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_agent_update(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    summary = await _get_store(hass).async_update(
        msg["chat_id"],
        title=msg.get("title"),
        memory=msg.get("memory"),
        entry_id=msg.get("entry_id"),
    )
    if summary is None:
        connection.send_error(msg["id"], "not_found", "Chat not found.")
        return
    connection.send_result(msg["id"], {"chat": summary})


@websocket_api.websocket_command(
    {
        vol.Required("type"): "ai_plugin/agent/delete",
        vol.Required("chat_id"): str,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_agent_delete(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    deleted = await _get_store(hass).async_delete(msg["chat_id"])
    connection.send_result(msg["id"], {"deleted": deleted})


@websocket_api.websocket_command(
    {
        vol.Required("type"): "ai_plugin/agent/send",
        vol.Required("chat_id"): str,
        vol.Optional("text", default=""): str,
        vol.Optional("entry_id"): str,
        vol.Optional("memory", default=True): bool,
        vol.Optional("language"): str,
        vol.Optional("images", default=[]): list,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_agent_send(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
    """Send a chat turn through the AI Plugin orchestrator with live streaming."""
    entry, data = _loaded_entry(hass, msg.get("entry_id"))
    if entry is None or data is None:
        connection.send_error(msg["id"], "not_loaded", "AI Plugin is not loaded.")
        return

    entity = data.get("conversation_entity")
    orchestrator = getattr(entity, "_orchestrator", None)
    if orchestrator is None:
        connection.send_error(msg["id"], "no_orchestrator", "Conversation agent not ready.")
        return

    raw_text = str(msg.get("text") or "").strip()
    raw_images: list[dict[str, Any]] = [
        img for img in (msg.get("images") or []) if isinstance(img, dict) and img.get("data")
    ][:4]
    if not raw_text and not raw_images:
        connection.send_error(msg["id"], "empty", "Message is empty.")
        return

    store = _get_store(hass)
    chat_id = msg["chat_id"]
    if await store.async_get(chat_id) is None:
        await store.async_create(
            entry_id=entry.entry_id,
            memory=bool(msg.get("memory", True)),
        )

    memory_on = bool(msg.get("memory", True))
    lang = str(msg.get("language") or hass.config.language or "de")
    user_obj = getattr(connection, "user", None)
    user_id: str | None = getattr(user_obj, "id", None)

    # Build attachments for the orchestrator (high-res) & compact thumbs for storage
    attachments: list[dict[str, Any]] = []
    thumbs: list[str] = []
    for img in raw_images:
        mime = str(img.get("mime_type") or "image/jpeg").lower()
        if not mime.startswith("image/"):
            mime = "image/jpeg"
        b64 = _clean_b64(str(img.get("data") or ""))
        if not b64:
            continue
        attachments.append({"type": "image", "data": b64, "mime_type": mime})
        thumb = str(img.get("thumb") or "").strip()
        if thumb.startswith("data:image/"):
            thumbs.append(thumb)

    user_msg = {
        "role": "user",
        "text": raw_text,
        "time": _now_iso(),
        "ephemeral": not memory_on,
        "images": thumbs,
    }
    chat_summary = await store.async_append_message(
        chat_id,
        user_msg,
        entry_id=entry.entry_id,
        memory=memory_on,
    )

    # If Memory is OFF, prepend `[Chat]` so AI Core skips archiving this turn
    effective_text = raw_text
    if not effective_text and attachments:
        effective_text = (
            "Bitte analysiere dieses Bild."
            if lang.lower().startswith("de")
            else "Please analyze this image."
        )
    if not memory_on and not _CHAT_PREFIX_RE.match(effective_text):
        outgoing_text = f"[Chat] {effective_text}"
    else:
        outgoing_text = effective_text

    cancelled = False
    task: asyncio.Task[None] | None = None

    def _emit(payload: dict[str, Any]) -> None:
        if not cancelled:
            connection.send_message(websocket_api.event_message(msg["id"], payload))

    def _unsub() -> None:
        nonlocal cancelled
        cancelled = True
        if task is not None and not task.done():
            task.cancel()

    connection.subscriptions[msg["id"]] = _unsub
    connection.send_result(msg["id"])

    if chat_summary is not None:
        _emit({"event": "chat_updated", "chat": chat_summary})

    async def _run() -> None:
        started = time.monotonic()

        def _on_delta(chunk: str) -> None:
            if chunk and not cancelled:
                _emit({"event": "delta", "text": chunk})

        try:
            reply = await orchestrator.async_process(
                message=outgoing_text,
                conversation_id=chat_id,
                language=lang,
                device_id=None,
                user_id=user_id,
                on_delta=_on_delta,
                attachments=attachments or None,
            )
            elapsed = round(time.monotonic() - started, 2)
            clean_reply = _strip_chat_tag(reply) if not memory_on else (reply or "")
            tools = list(getattr(orchestrator, "last_tools", None) or [])
            safeguards = list(getattr(orchestrator, "last_safeguards", None) or [])
            model_name = str(entry.options.get(CONF_MODEL) or "")

            assistant_msg = {
                "role": "assistant",
                "text": clean_reply,
                "time": _now_iso(),
                "seconds": elapsed,
                "model": model_name,
                "entry_title": entry.title,
                "tools": tools,
                "safeguards": safeguards,
                "ephemeral": not memory_on,
            }
            updated = await store.async_append_message(
                chat_id,
                assistant_msg,
                entry_id=entry.entry_id,
                memory=memory_on,
            )

            activity = data.get("activity")
            if activity is not None:
                activity.record(
                    text=raw_text or "[Bild]",
                    reply=clean_reply,
                    seconds=elapsed,
                    device=None,
                    kind="answered",
                    tools=tools,
                    safeguards=safeguards,
                    conversation_id=chat_id,
                )

            _emit(
                {
                    "event": "done",
                    "message": assistant_msg,
                    "chat": updated,
                }
            )
        except asyncio.CancelledError:
            return
        except Exception as exc:  # noqa: BLE001
            _LOGGER.warning("AI Studio Agent turn failed: %s", exc)
            elapsed = round(time.monotonic() - started, 2)
            activity = data.get("activity")
            if activity is not None:
                activity.record(
                    text=raw_text or "[Bild]",
                    reply=str(exc),
                    seconds=elapsed,
                    device=None,
                    kind="error",
                    error=str(exc),
                    conversation_id=chat_id,
                )
            _emit({"event": "error", "error": str(exc)})

    task = hass.async_create_task(_run())


_AGENT_COMMANDS = (
    ws_agent_list,
    ws_agent_get,
    ws_agent_create,
    ws_agent_update,
    ws_agent_delete,
    ws_agent_send,
)


def async_register_agent_commands(hass: HomeAssistant) -> None:
    for command in _AGENT_COMMANDS:
        websocket_api.async_register_command(hass, command)