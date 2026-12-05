"""Persistent Agent/Chat backend for AI Studio (SQLite-backed).

Stores conversations and retention settings in a dedicated SQLite database
inside Home Assistant's `.storage` directory (automatically migrating existing
JSON chats on first run), authenticates turns with the logged-in HA admin user,
supports multimodal image and text/code file attachments, live delta streaming,
chat renaming, and per-chat memory toggling via the `[Chat]` ephemeral prefix.
"""

from __future__ import annotations

import asyncio
from datetime import UTC, datetime
import json
import logging
from pathlib import Path
import re
import sqlite3
import time
from typing import Any

import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant
from homeassistant.helpers.storage import Store
from homeassistant.util import ulid as ulid_util

from ..const import CONF_MODEL, DOMAIN

_LOGGER = logging.getLogger(__name__)

_LEGACY_STORAGE_VERSION = 1
_LEGACY_STORAGE_KEY = f"{DOMAIN}_agent_chats"
_STORE_DATA_KEY = "_agent_store"

_DEFAULT_MAX_CHATS = 500
_DEFAULT_MAX_MESSAGES = 1000
_MIN_CHATS = 10
_MAX_CHATS_LIMIT = 50_000
_MIN_MESSAGES = 20
_MAX_MESSAGES_LIMIT = 50_000

_MAX_IMAGES = 4
_MAX_FILES = 5
_MAX_FILE_CHARS = 120_000

_CHAT_PREFIX_RE = re.compile(r"^\s*\[chat\]\s*:?\s*", re.IGNORECASE)

_EXT_LANG_MAP: dict[str, str] = {
    "yml": "yaml",
    "yaml": "yaml",
    "py": "python",
    "js": "javascript",
    "mjs": "javascript",
    "ts": "typescript",
    "tsx": "tsx",
    "jsx": "jsx",
    "json": "json",
    "sh": "bash",
    "bash": "bash",
    "zsh": "bash",
    "ps1": "powershell",
    "sql": "sql",
    "html": "html",
    "htm": "html",
    "css": "css",
    "scss": "scss",
    "xml": "xml",
    "toml": "toml",
    "ini": "ini",
    "cfg": "ini",
    "conf": "nginx",
    "md": "markdown",
    "txt": "text",
    "log": "log",
    "csv": "csv",
    "c": "c",
    "cpp": "cpp",
    "h": "c",
    "rs": "rust",
    "go": "go",
    "java": "java",
    "php": "php",
    "rb": "ruby",
    "dockerfile": "dockerfile",
}


def _now_iso() -> str:
    return datetime.now(UTC).isoformat()


def _clamp_int(val: Any, default: int, lo: int, hi: int) -> int:
    try:
        parsed = int(val)
    except (TypeError, ValueError):
        return default
    return max(lo, min(hi, parsed))


def _clean_b64(raw: str) -> str:
    data = str(raw or "").strip()
    if "," in data and data.lower().startswith("data:"):
        return data.split(",", 1)[1].strip()
    return data


def _strip_chat_tag(text: str) -> str:
    cleaned = _CHAT_PREFIX_RE.sub("", text or "", count=1)
    return cleaned if cleaned else (text or "")


def _auto_title(
    text: str,
    has_images: bool,
    file_names: list[str] | None = None,
) -> str:
    clean = " ".join((text or "").split())
    if not clean:
        if file_names:
            first = file_names[0]
            return first if len(first) <= 46 else first[:45].rstrip() + "…"
        return "Bildanalyse" if has_images else "Neuer Chat"
    return clean if len(clean) <= 46 else clean[:45].rstrip() + "…"


def _loads_list(raw: str | None) -> list[Any]:
    if not raw:
        return []
    try:
        parsed = json.loads(raw)
        return parsed if isinstance(parsed, list) else []
    except Exception:  # noqa: BLE001
        return []


class AgentChatStore:
    """Async SQLite store for Agent chat histories & settings in HA `.storage`."""

    def __init__(self, hass: HomeAssistant) -> None:
        self._hass = hass
        self._db_path = hass.config.path(".storage", f"{DOMAIN}_agent_chats.db")
        self._legacy_store: Store[dict[str, Any]] = Store(
            hass, _LEGACY_STORAGE_VERSION, _LEGACY_STORAGE_KEY
        )
        self._lock = asyncio.Lock()
        self._ready = False

    def _connect(self) -> sqlite3.Connection:
        Path(self._db_path).parent.mkdir(parents=True, exist_ok=True)
        conn = sqlite3.connect(self._db_path, timeout=15.0)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("PRAGMA synchronous=NORMAL;")
        conn.execute("PRAGMA foreign_keys=ON;")
        return conn

    def _get_limits(self, conn: sqlite3.Connection) -> tuple[int, int]:
        rows = conn.execute(
            "SELECT key, value FROM settings WHERE key IN ('max_chats', 'max_messages')"
        ).fetchall()
        raw = {r["key"]: r["value"] for r in rows}
        max_chats = _clamp_int(
            raw.get("max_chats"), _DEFAULT_MAX_CHATS, _MIN_CHATS, _MAX_CHATS_LIMIT
        )
        max_messages = _clamp_int(
            raw.get("max_messages"),
            _DEFAULT_MAX_MESSAGES,
            _MIN_MESSAGES,
            _MAX_MESSAGES_LIMIT,
        )
        return max_chats, max_messages

    def _init_schema_sync(self) -> int:
        with self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS settings (
                    key TEXT PRIMARY KEY,
                    value TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS chats (
                    id TEXT PRIMARY KEY,
                    title TEXT NOT NULL,
                    auto_titled INTEGER NOT NULL DEFAULT 1,
                    entry_id TEXT,
                    memory INTEGER NOT NULL DEFAULT 1,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_chats_updated
                    ON chats(updated_at DESC);

                CREATE TABLE IF NOT EXISTS messages (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    chat_id TEXT NOT NULL,
                    role TEXT NOT NULL,
                    text TEXT NOT NULL DEFAULT '',
                    time TEXT NOT NULL,
                    ephemeral INTEGER NOT NULL DEFAULT 0,
                    seconds REAL,
                    model TEXT,
                    entry_title TEXT,
                    tools_json TEXT NOT NULL DEFAULT '[]',
                    safeguards_json TEXT NOT NULL DEFAULT '[]',
                    images_json TEXT NOT NULL DEFAULT '[]',
                    files_json TEXT NOT NULL DEFAULT '[]',
                    FOREIGN KEY (chat_id) REFERENCES chats(id) ON DELETE CASCADE
                );
                CREATE INDEX IF NOT EXISTS idx_messages_chat
                    ON messages(chat_id, id ASC);
                """
            )
            cols = {
                row["name"]
                for row in conn.execute("PRAGMA table_info(messages)").fetchall()
            }
            if "files_json" not in cols:
                conn.execute(
                    "ALTER TABLE messages ADD COLUMN files_json TEXT NOT NULL DEFAULT '[]'"
                )
            row = conn.execute("SELECT COUNT(*) AS cnt FROM chats").fetchone()
            return int(row["cnt"]) if row else 0

    def _import_legacy_sync(self, chats: list[dict[str, Any]]) -> None:
        with self._connect() as conn:
            max_chats, max_messages = self._get_limits(conn)
            for c in chats[:max_chats]:
                cid = str(c.get("id") or ulid_util.ulid_now())
                now = _now_iso()
                conn.execute(
                    """
                    INSERT OR IGNORE INTO chats
                        (id, title, auto_titled, entry_id, memory, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        cid,
                        str(c.get("title") or "Neuer Chat")[:80],
                        1 if c.get("auto_titled", True) else 0,
                        c.get("entry_id"),
                        1 if c.get("memory", True) else 0,
                        str(c.get("created_at") or now),
                        str(c.get("updated_at") or now),
                    ),
                )
                for m in (c.get("messages") or [])[-max_messages:]:
                    conn.execute(
                        """
                        INSERT INTO messages (
                            chat_id, role, text, time, ephemeral, seconds,
                            model, entry_title, tools_json, safeguards_json,
                            images_json, files_json
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            cid,
                            str(m.get("role") or "user"),
                            str(m.get("text") or ""),
                            str(m.get("time") or now),
                            1 if m.get("ephemeral") else 0,
                            m.get("seconds"),
                            m.get("model"),
                            m.get("entry_title"),
                            json.dumps(m.get("tools") or [], ensure_ascii=False),
                            json.dumps(m.get("safeguards") or [], ensure_ascii=False),
                            json.dumps(m.get("images") or [], ensure_ascii=False),
                            json.dumps(m.get("files") or [], ensure_ascii=False),
                        ),
                    )

    async def _ensure_ready(self) -> None:
        if self._ready:
            return
        count = await self._hass.async_add_executor_job(self._init_schema_sync)
        if count == 0:
            try:
                legacy = await self._legacy_store.async_load()
                if (
                    isinstance(legacy, dict)
                    and isinstance(legacy.get("chats"), list)
                    and legacy["chats"]
                ):
                    await self._hass.async_add_executor_job(
                        self._import_legacy_sync, legacy["chats"]
                    )
                    _LOGGER.info(
                        "Migrated %d AI Studio agent chats from JSON store to SQLite.",
                        len(legacy["chats"]),
                    )
            except Exception as exc:  # noqa: BLE001
                _LOGGER.debug("Legacy chat migration skipped: %s", exc)
        self._ready = True

    def _get_settings_sync(self) -> dict[str, int]:
        with self._connect() as conn:
            max_chats, max_messages = self._get_limits(conn)
            row = conn.execute("SELECT COUNT(*) AS cnt FROM chats").fetchone()
            chat_count = int(row["cnt"]) if row else 0
            return {
                "max_chats": max_chats,
                "max_messages": max_messages,
                "chat_count": chat_count,
            }

    def _save_settings_sync(
        self,
        max_chats: int | None,
        max_messages: int | None,
    ) -> dict[str, int]:
        with self._connect() as conn:
            cur_chats, cur_msgs = self._get_limits(conn)
            new_chats = (
                _clamp_int(max_chats, cur_chats, _MIN_CHATS, _MAX_CHATS_LIMIT)
                if max_chats is not None
                else cur_chats
            )
            new_msgs = (
                _clamp_int(max_messages, cur_msgs, _MIN_MESSAGES, _MAX_MESSAGES_LIMIT)
                if max_messages is not None
                else cur_msgs
            )
            conn.execute(
                """
                INSERT INTO settings (key, value) VALUES ('max_chats', ?)
                ON CONFLICT(key) DO UPDATE SET value = excluded.value
                """,
                (str(new_chats),),
            )
            conn.execute(
                """
                INSERT INTO settings (key, value) VALUES ('max_messages', ?)
                ON CONFLICT(key) DO UPDATE SET value = excluded.value
                """,
                (str(new_msgs),),
            )
            # Prune excess chats & messages if limits were lowered
            conn.execute(
                """
                DELETE FROM chats
                WHERE id NOT IN (
                    SELECT id FROM chats ORDER BY updated_at DESC LIMIT ?
                )
                """,
                (new_chats,),
            )
            conn.execute(
                """
                DELETE FROM messages
                WHERE id NOT IN (
                    SELECT id FROM (
                        SELECT id, ROW_NUMBER() OVER (
                            PARTITION BY chat_id ORDER BY id DESC
                        ) AS rn
                        FROM messages
                    )
                    WHERE rn <= ?
                )
                """,
                (new_msgs,),
            )
            row = conn.execute("SELECT COUNT(*) AS cnt FROM chats").fetchone()
            chat_count = int(row["cnt"]) if row else 0
            return {
                "max_chats": new_chats,
                "max_messages": new_msgs,
                "chat_count": chat_count,
            }

    def _list_sync(self) -> list[dict[str, Any]]:
        with self._connect() as conn:
            max_chats, _ = self._get_limits(conn)
            rows = conn.execute(
                """
                SELECT
                    c.id, c.title, c.entry_id, c.memory,
                    c.created_at, c.updated_at,
                    COUNT(m.id) AS count
                FROM chats c
                LEFT JOIN messages m ON m.chat_id = c.id
                GROUP BY c.id
                ORDER BY c.updated_at DESC
                LIMIT ?
                """,
                (max_chats,),
            ).fetchall()
            return [
                {
                    "id": r["id"],
                    "title": r["title"] or "Neuer Chat",
                    "entry_id": r["entry_id"],
                    "memory": bool(r["memory"]),
                    "created_at": r["created_at"],
                    "updated_at": r["updated_at"],
                    "count": int(r["count"] or 0),
                }
                for r in rows
            ]

    def _summary_sync(
        self, conn: sqlite3.Connection, chat_id: str
    ) -> dict[str, Any] | None:
        row = conn.execute(
            """
            SELECT
                c.id, c.title, c.entry_id, c.memory,
                c.created_at, c.updated_at,
                COUNT(m.id) AS count
            FROM chats c
            LEFT JOIN messages m ON m.chat_id = c.id
            WHERE c.id = ?
            GROUP BY c.id
            """,
            (chat_id,),
        ).fetchone()
        if row is None:
            return None
        return {
            "id": row["id"],
            "title": row["title"] or "Neuer Chat",
            "entry_id": row["entry_id"],
            "memory": bool(row["memory"]),
            "created_at": row["created_at"],
            "updated_at": row["updated_at"],
            "count": int(row["count"] or 0),
        }

    def _get_sync(self, chat_id: str) -> dict[str, Any] | None:
        with self._connect() as conn:
            chat = conn.execute(
                "SELECT * FROM chats WHERE id = ?", (chat_id,)
            ).fetchone()
            if chat is None:
                return None
            msg_rows = conn.execute(
                "SELECT * FROM messages WHERE chat_id = ? ORDER BY id ASC",
                (chat_id,),
            ).fetchall()
            messages: list[dict[str, Any]] = []
            for m in msg_rows:
                item: dict[str, Any] = {
                    "role": m["role"],
                    "text": m["text"] or "",
                    "time": m["time"],
                    "ephemeral": bool(m["ephemeral"]),
                }
                if m["role"] == "user":
                    item["images"] = _loads_list(m["images_json"])
                    item["files"] = _loads_list(m["files_json"])
                else:
                    item["seconds"] = m["seconds"]
                    item["model"] = m["model"] or ""
                    item["entry_title"] = m["entry_title"] or ""
                    item["tools"] = _loads_list(m["tools_json"])
                    item["safeguards"] = _loads_list(m["safeguards_json"])
                messages.append(item)
            return {
                "id": chat["id"],
                "title": chat["title"] or "Neuer Chat",
                "auto_titled": bool(chat["auto_titled"]),
                "entry_id": chat["entry_id"],
                "memory": bool(chat["memory"]),
                "created_at": chat["created_at"],
                "updated_at": chat["updated_at"],
                "messages": messages,
            }

    def _create_sync(
        self,
        entry_id: str | None,
        memory: bool,
        title: str,
    ) -> dict[str, Any]:
        now = _now_iso()
        chat_id = ulid_util.ulid_now()
        clean_title = title.strip()[:80] or "Neuer Chat"
        auto_titled = 0 if title.strip() else 1
        with self._connect() as conn:
            max_chats, _ = self._get_limits(conn)
            conn.execute(
                """
                INSERT INTO chats
                    (id, title, auto_titled, entry_id, memory, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    chat_id,
                    clean_title,
                    auto_titled,
                    entry_id,
                    1 if memory else 0,
                    now,
                    now,
                ),
            )
            conn.execute(
                """
                DELETE FROM chats
                WHERE id NOT IN (
                    SELECT id FROM chats ORDER BY updated_at DESC LIMIT ?
                )
                """,
                (max_chats,),
            )
        return {
            "id": chat_id,
            "title": clean_title,
            "auto_titled": bool(auto_titled),
            "entry_id": entry_id,
            "memory": bool(memory),
            "created_at": now,
            "updated_at": now,
            "messages": [],
        }

    def _update_sync(
        self,
        chat_id: str,
        title: str | None,
        memory: bool | None,
        entry_id: str | None,
    ) -> dict[str, Any] | None:
        with self._connect() as conn:
            existing = conn.execute(
                "SELECT id FROM chats WHERE id = ?", (chat_id,)
            ).fetchone()
            if existing is None:
                return None
            sets: list[str] = ["updated_at = ?"]
            params: list[Any] = [_now_iso()]
            if title is not None and title.strip():
                sets.append("title = ?")
                params.append(title.strip()[:80])
                sets.append("auto_titled = 0")
            if memory is not None:
                sets.append("memory = ?")
                params.append(1 if memory else 0)
            if entry_id is not None:
                sets.append("entry_id = ?")
                params.append(entry_id)
            params.append(chat_id)
            conn.execute(
                f"UPDATE chats SET {', '.join(sets)} WHERE id = ?",
                params,
            )
            return self._summary_sync(conn, chat_id)

    def _delete_sync(self, chat_id: str) -> bool:
        with self._connect() as conn:
            cur = conn.execute("DELETE FROM chats WHERE id = ?", (chat_id,))
            return cur.rowcount > 0

    def _append_message_sync(
        self,
        chat_id: str,
        message: dict[str, Any],
        entry_id: str | None,
        memory: bool | None,
    ) -> dict[str, Any] | None:
        with self._connect() as conn:
            chat = conn.execute(
                "SELECT id, title, auto_titled FROM chats WHERE id = ?",
                (chat_id,),
            ).fetchone()
            if chat is None:
                return None

            _, max_messages = self._get_limits(conn)

            conn.execute(
                """
                INSERT INTO messages (
                    chat_id, role, text, time, ephemeral, seconds,
                    model, entry_title, tools_json, safeguards_json,
                    images_json, files_json
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    chat_id,
                    str(message.get("role") or "user"),
                    str(message.get("text") or ""),
                    str(message.get("time") or _now_iso()),
                    1 if message.get("ephemeral") else 0,
                    message.get("seconds"),
                    message.get("model"),
                    message.get("entry_title"),
                    json.dumps(message.get("tools") or [], ensure_ascii=False),
                    json.dumps(message.get("safeguards") or [], ensure_ascii=False),
                    json.dumps(message.get("images") or [], ensure_ascii=False),
                    json.dumps(message.get("files") or [], ensure_ascii=False),
                ),
            )

            conn.execute(
                """
                DELETE FROM messages
                WHERE chat_id = ? AND id NOT IN (
                    SELECT id FROM messages
                    WHERE chat_id = ?
                    ORDER BY id DESC
                    LIMIT ?
                )
                """,
                (chat_id, chat_id, max_messages),
            )

            cnt_row = conn.execute(
                "SELECT COUNT(*) AS cnt FROM messages WHERE chat_id = ?",
                (chat_id,),
            ).fetchone()
            msg_count = int(cnt_row["cnt"]) if cnt_row else 1

            sets: list[str] = ["updated_at = ?"]
            params: list[Any] = [_now_iso()]

            if (
                message.get("role") == "user"
                and (
                    bool(chat["auto_titled"])
                    or chat["title"] in ("Neuer Chat", "New Chat", "")
                )
                and msg_count <= 2
            ):
                file_names = [
                    str(f.get("name"))
                    for f in (message.get("files") or [])
                    if isinstance(f, dict) and f.get("name")
                ]
                new_title = _auto_title(
                    str(message.get("text") or ""),
                    bool(message.get("images")),
                    file_names,
                )
                sets.append("title = ?")
                params.append(new_title)
                sets.append("auto_titled = 0")

            if entry_id is not None:
                sets.append("entry_id = ?")
                params.append(entry_id)
            if memory is not None:
                sets.append("memory = ?")
                params.append(1 if memory else 0)

            params.append(chat_id)
            conn.execute(
                f"UPDATE chats SET {', '.join(sets)} WHERE id = ?",
                params,
            )
            return self._summary_sync(conn, chat_id)

    async def async_get_settings(self) -> dict[str, int]:
        async with self._lock:
            await self._ensure_ready()
            return await self._hass.async_add_executor_job(self._get_settings_sync)

    async def async_save_settings(
        self,
        *,
        max_chats: int | None = None,
        max_messages: int | None = None,
    ) -> dict[str, int]:
        async with self._lock:
            await self._ensure_ready()
            return await self._hass.async_add_executor_job(
                self._save_settings_sync, max_chats, max_messages
            )

    async def async_list(self) -> list[dict[str, Any]]:
        async with self._lock:
            await self._ensure_ready()
            return await self._hass.async_add_executor_job(self._list_sync)

    async def async_get(self, chat_id: str) -> dict[str, Any] | None:
        async with self._lock:
            await self._ensure_ready()
            return await self._hass.async_add_executor_job(self._get_sync, chat_id)

    async def async_create(
        self,
        *,
        entry_id: str | None = None,
        memory: bool = True,
        title: str = "",
    ) -> dict[str, Any]:
        async with self._lock:
            await self._ensure_ready()
            return await self._hass.async_add_executor_job(
                self._create_sync, entry_id, memory, title
            )

    async def async_update(
        self,
        chat_id: str,
        *,
        title: str | None = None,
        memory: bool | None = None,
        entry_id: str | None = None,
    ) -> dict[str, Any] | None:
        async with self._lock:
            await self._ensure_ready()
            return await self._hass.async_add_executor_job(
                self._update_sync, chat_id, title, memory, entry_id
            )

    async def async_delete(self, chat_id: str) -> bool:
        async with self._lock:
            await self._ensure_ready()
            return await self._hass.async_add_executor_job(self._delete_sync, chat_id)

    async def async_append_message(
        self,
        chat_id: str,
        message: dict[str, Any],
        *,
        entry_id: str | None = None,
        memory: bool | None = None,
    ) -> dict[str, Any] | None:
        async with self._lock:
            await self._ensure_ready()
            return await self._hass.async_add_executor_job(
                self._append_message_sync, chat_id, message, entry_id, memory
            )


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


@websocket_api.websocket_command({vol.Required("type"): "ai_plugin/agent/settings/get"})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_agent_settings_get(
    hass: HomeAssistant, connection, msg: dict[str, Any]
) -> None:
    settings = await _get_store(hass).async_get_settings()
    connection.send_result(msg["id"], settings)


@websocket_api.websocket_command(
    {
        vol.Required("type"): "ai_plugin/agent/settings/save",
        vol.Optional("max_chats"): vol.Coerce(int),
        vol.Optional("max_messages"): vol.Coerce(int),
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_agent_settings_save(
    hass: HomeAssistant, connection, msg: dict[str, Any]
) -> None:
    settings = await _get_store(hass).async_save_settings(
        max_chats=msg.get("max_chats"),
        max_messages=msg.get("max_messages"),
    )
    connection.send_result(msg["id"], settings)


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
        vol.Optional("files", default=[]): list,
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
    ][:_MAX_IMAGES]
    raw_files: list[dict[str, Any]] = [
        f for f in (msg.get("files") or []) if isinstance(f, dict) and f.get("content")
    ][:_MAX_FILES]

    if not raw_text and not raw_images and not raw_files:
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

    # Image attachments (high-res to orchestrator, compact thumbs to SQLite)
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

    # Text / script / YAML file attachments (injected cleanly as code blocks)
    stored_files: list[dict[str, Any]] = []
    file_blocks: list[str] = []
    for f in raw_files:
        fname = Path(str(f.get("name") or "datei.txt")).name[:120]
        content = str(f.get("content") or "").replace("\x00", "")
        if not content.strip():
            continue
        if len(content) > _MAX_FILE_CHARS:
            content = content[:_MAX_FILE_CHARS] + "\n\n[... Datei auf 120.000 Zeichen gekürzt ...]"
        ext = Path(fname).suffix.lstrip(".").lower()
        lang_hint = _EXT_LANG_MAP.get(ext, ext if ext.isalnum() else "")
        size_bytes = int(f.get("size") or len(content.encode("utf-8", errors="ignore")))
        stored_files.append({"name": fname, "size": size_bytes, "ext": ext})
        file_blocks.append(f"### Datei: `{fname}`\n```{lang_hint}\n{content}\n```")

    user_msg = {
        "role": "user",
        "text": raw_text,
        "time": _now_iso(),
        "ephemeral": not memory_on,
        "images": thumbs,
        "files": stored_files,
    }
    chat_summary = await store.async_append_message(
        chat_id,
        user_msg,
        entry_id=entry.entry_id,
        memory=memory_on,
    )

    effective_text = raw_text
    if not effective_text:
        if file_blocks and attachments:
            effective_text = (
                "Bitte analysiere die angehängten Dateien und Bilder."
                if lang.lower().startswith("de")
                else "Please analyze the attached files and images."
            )
        elif file_blocks:
            effective_text = (
                "Bitte analysiere die angehängte(n) Datei(en)."
                if lang.lower().startswith("de")
                else "Please analyze the attached file(s)."
            )
        elif attachments:
            effective_text = (
                "Bitte analysiere dieses Bild."
                if lang.lower().startswith("de")
                else "Please analyze this image."
            )

    if file_blocks:
        effective_text = f"{effective_text}\n\n" + "\n\n".join(file_blocks)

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
                log_label = raw_text or (
                    ", ".join(f["name"] for f in stored_files)
                    if stored_files
                    else "[Bild]"
                )
                activity.record(
                    text=log_label,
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
                log_label = raw_text or (
                    ", ".join(f["name"] for f in stored_files)
                    if stored_files
                    else "[Bild]"
                )
                activity.record(
                    text=log_label,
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
    ws_agent_settings_get,
    ws_agent_settings_save,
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