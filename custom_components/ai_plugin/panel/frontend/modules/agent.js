/*
 * AI Studio — Persistent Agent Chat Workspace, Streaming, Attachments & Modals
 */

import { esc, ago, fmtBytes, icon, copyText, compressImage } from "./utils.js";

// ── Modals (Rename & Storage Limits) ───────────────────────────────────────

export function openRenameModal(panel, chatId) {
  const summary = panel._agentChats.find((c) => c.id === chatId);
  const currentTitle =
    (panel._agentChat?.id === chatId ? panel._agentChat.title : summary?.title) || "";
  panel._renameChatId = chatId;
  const box = panel.shadowRoot.getElementById("modal-slot");
  box.innerHTML = `
    <div class="overlay">
      <div class="modal">
        <h3>${panel._t("Chat umbenennen", "Rename chat")}</h3>
        <input id="rename-input" type="text" maxlength="80" value="${esc(currentTitle)}" placeholder="${panel._t("Neuer Chat-Titel…", "New chat title…")}">
        <div class="row" style="justify-content:flex-end;">
          <button type="button" class="btn ghost sm" data-act="rename-cancel">${panel._t("Abbrechen", "Cancel")}</button>
          <button type="button" class="btn sm" data-act="rename-save">${panel._t("Speichern", "Save")}</button>
        </div>
      </div>
    </div>`;
  requestAnimationFrame(() => {
    const inp = panel.shadowRoot.getElementById("rename-input");
    if (inp) {
      inp.focus();
      inp.select();
    }
  });
}

export function closeRenameModal(panel) {
  panel._renameChatId = null;
  const box = panel.shadowRoot.getElementById("modal-slot");
  if (box) box.innerHTML = "";
}

export async function submitRenameModal(panel) {
  const chatId = panel._renameChatId;
  const inp = panel.shadowRoot.getElementById("rename-input");
  const newTitle = (inp?.value || "").trim();
  if (!chatId || !newTitle) {
    closeRenameModal(panel);
    return;
  }
  closeRenameModal(panel);
  try {
    const r = await panel._ws("ai_plugin/agent/update", {
      chat_id: chatId,
      title: newTitle,
    });
    if (r?.chat) {
      upsertAgentSummary(panel, r.chat);
      if (panel._agentChat?.id === chatId) {
        panel._agentChat.title = r.chat.title;
      }
      updateAgentHeaderTitle(panel);
      renderAgentSidebarOnly(panel);
      panel._toast(panel._t("Chat umbenannt.", "Chat renamed."));
    }
  } catch (err) {
    panel._toast(err.message || String(err), true);
  }
}

export async function openAgentSettingsModal(panel) {
  try {
    panel._agentSettings = await panel._ws("ai_plugin/agent/settings/get");
  } catch (err) {
    panel._toast(`Agent: ${err.message || err}`, true);
    return;
  }
  const s = panel._agentSettings || {
    max_chats: 500,
    max_messages: 1000,
    chat_count: panel._agentChats.length,
  };
  const box = panel.shadowRoot.getElementById("modal-slot");
  box.innerHTML = `
    <div class="overlay">
      <div class="modal">
        <h3>${panel._t("Agent-Chat Speicherlimits", "Agent Chat Storage Limits")}</h3>
        <div class="small">
          ${panel._t(
            `Aktuell gespeicherte Chats in SQLite: ${s.chat_count}. Älteste Chats bzw. älteste Nachrichten pro Chat werden automatisch bereinigt, sobald ein Limit überschritten wird.`,
            `Currently stored chats in SQLite: ${s.chat_count}. Oldest chats or oldest messages per chat are automatically pruned once a limit is exceeded.`
          )}
        </div>
        <div class="form-grid">
          <div class="fg">
            <label>${panel._t("Max. Chats (10–50.000)", "Max chats (10–50,000)")}</label>
            <input id="ag-set-max-chats" type="number" min="10" max="50000" value="${esc(s.max_chats)}">
          </div>
          <div class="fg">
            <label>${panel._t("Max. Nachrichten / Chat (20–50.000)", "Max messages / chat (20–50,000)")}</label>
            <input id="ag-set-max-messages" type="number" min="20" max="50000" value="${esc(s.max_messages)}">
          </div>
        </div>
        <div id="ag-set-warn"></div>
        <div class="row" style="justify-content:flex-end;">
          <button type="button" class="btn ghost sm" data-act="ag-settings-cancel">${panel._t("Abbrechen", "Cancel")}</button>
          <button type="button" class="btn sm" data-act="ag-settings-save">${panel._t("Speichern", "Save")}</button>
        </div>
      </div>
    </div>`;
  updateAgentSettingsWarning(panel);
  requestAnimationFrame(() => panel.shadowRoot.getElementById("ag-set-max-chats")?.focus());
}

export function updateAgentSettingsWarning(panel) {
  const warnEl = panel.shadowRoot.getElementById("ag-set-warn");
  const inp = panel.shadowRoot.getElementById("ag-set-max-chats");
  if (!warnEl || !inp) return;
  const val = parseInt(inp.value, 10);
  const count = panel._agentSettings?.chat_count ?? panel._agentChats.length;
  if (Number.isFinite(val) && val >= 10 && val < count) {
    const diff = count - val;
    warnEl.innerHTML = `<div class="notice amber">${panel._t(
      `Achtung: Beim Speichern werden die ${diff} ältesten Chats dauerhaft gelöscht.`,
      `Warning: Saving will permanently delete the ${diff} oldest chats.`
    )}</div>`;
  } else {
    warnEl.innerHTML = "";
  }
}

export function closeAgentSettingsModal(panel) {
  const box = panel.shadowRoot.getElementById("modal-slot");
  if (box) box.innerHTML = "";
}

export async function submitAgentSettingsModal(panel) {
  const maxChats = parseInt(panel.shadowRoot.getElementById("ag-set-max-chats")?.value || "", 10);
  const maxMessages = parseInt(panel.shadowRoot.getElementById("ag-set-max-messages")?.value || "", 10);
  closeAgentSettingsModal(panel);
  try {
    const res = await panel._ws("ai_plugin/agent/settings/save", {
      ...(Number.isFinite(maxChats) ? { max_chats: maxChats } : {}),
      ...(Number.isFinite(maxMessages) ? { max_messages: maxMessages } : {}),
    });
    panel._agentSettings = res;
    const openId = panel._agentChat?.id;
    await loadAgentList(panel, false);
    if (openId) {
      if (panel._agentChats.some((c) => c.id === openId)) {
        await selectAgentChat(panel, openId);
      } else {
        panel._agentChat = null;
        panel._renderMain();
      }
    }
    panel._toast(
      panel._t(
        `Limits gespeichert (max. ${res.max_chats} Chats · ${res.max_messages} Nachrichten/Chat).`,
        `Limits saved (max ${res.max_chats} chats · ${res.max_messages} messages/chat).`
      )
    );
  } catch (err) {
    panel._toast(err.message || String(err), true);
  }
}

// ── Session & Stream Lifecycle ─────────────────────────────────────────────

export async function openAgentMode(panel) {
  panel._agentMode = true;
  panel.setAttribute("agent-mode", "");
  panel._renderAgentButton();
  panel._renderMain();
  if (!panel._agentLoaded) {
    await loadAgentList(panel, true);
  } else {
    scrollAgentBottom(panel);
  }
}

export function closeAgentMode(panel) {
  panel._agentMode = false;
  panel.removeAttribute("agent-mode");
  panel._renderAgentButton();
  panel._render();
  panel._loadTabData();
}

export async function loadAgentList(panel, openFirst = false) {
  try {
    const r = await panel._ws("ai_plugin/agent/list");
    panel._agentChats = r.chats || [];
    panel._agentLoaded = true;
    if (openFirst && !panel._agentChat && panel._agentChats.length) {
      await selectAgentChat(panel, panel._agentChats[0].id);
      return;
    }
  } catch (e) {
    panel._toast(`Agent: ${e.message || e}`, true);
  }
  if (panel._agentMode) panel._renderMain();
}

export async function selectAgentChat(panel, chatId) {
  stopAgentStream(panel);
  try {
    const r = await panel._ws("ai_plugin/agent/get", { chat_id: chatId });
    panel._agentChat = r.chat;
    panel._agentMemory = Boolean(r.chat?.memory ?? true);
    panel._agentSideOpen = false;
    if (r.chat?.entry_id && panel._entries.some((e) => e.entry_id === r.chat.entry_id && e.loaded)) {
      if (panel._entryId !== r.chat.entry_id) {
        panel._entryId = r.chat.entry_id;
        panel._renderNav();
        panel._loadStatus().then(() => panel._renderHeaderStatus());
      }
    }
  } catch (e) {
    panel._toast(`Agent: ${e.message || e}`, true);
  }
  if (panel._agentMode) {
    panel._renderMain();
    scrollAgentBottom(panel);
  }
}

export async function newAgentChat(panel) {
  stopAgentStream(panel);
  panel._agentChat = null;
  panel._agentPendingImgs = [];
  panel._agentPendingFiles = [];
  panel._agentSideOpen = false;
  panel._renderMain();
  panel.shadowRoot.getElementById("ag-input")?.focus();
}

export async function deleteAgentChat(panel, chatId) {
  const target = panel._agentChats.find((c) => c.id === chatId);
  const ok = await panel._confirm(
    panel._t("Chat löschen?", "Delete chat?"),
    panel._t(
      `"${target?.title || "Chat"}" dauerhaft aus Home Assistant entfernen?`,
      `Permanently delete "${target?.title || "Chat"}" from Home Assistant?`
    ),
    panel._t("Löschen", "Delete"),
    true
  );
  if (!ok) return;
  try {
    await panel._ws("ai_plugin/agent/delete", { chat_id: chatId });
    panel._agentChats = panel._agentChats.filter((c) => c.id !== chatId);
    if (panel._agentChat?.id === chatId) {
      panel._agentChat = null;
      if (panel._agentChats.length) {
        await selectAgentChat(panel, panel._agentChats[0].id);
        return;
      }
    }
    panel._renderMain();
  } catch (e) {
    panel._toast(e.message || String(e), true);
  }
}

export function stopAgentStream(panel) {
  if (panel._agentUnsub) {
    try {
      panel._agentUnsub();
    } catch (_e) {
      /* ignore */
    }
    panel._agentUnsub = null;
  }
  panel._agentStreaming = false;
  panel._agentStreamText = "";
}

export async function sendAgentMessage(panel) {
  if (panel._agentStreaming) return;
  const inp = panel.shadowRoot.getElementById("ag-input");
  const text = (inp ? inp.value : panel._agentDraft).trim();
  const images = [...panel._agentPendingImgs];
  const files = [...panel._agentPendingFiles];
  if (!text && !images.length && !files.length) return;

  // Ensure persistent chat exists in HA SQLite storage
  if (!panel._agentChat) {
    try {
      const created = await panel._ws("ai_plugin/agent/create", {
        entry_id: panel._entryId,
        memory: panel._agentMemory,
      });
      panel._agentChat = created.chat;
      upsertAgentSummary(panel, {
        id: created.chat.id,
        title: created.chat.title,
        entry_id: created.chat.entry_id,
        memory: created.chat.memory,
        updated_at: created.chat.updated_at,
        count: 0,
      });
    } catch (e) {
      panel._toast(`Agent: ${e.message || e}`, true);
      return;
    }
  }

  // Clear composer immediately
  panel._agentDraft = "";
  panel._agentPendingImgs = [];
  panel._agentPendingFiles = [];
  if (inp) {
    inp.value = "";
    inp.style.height = "auto";
  }

  // Optimistically show user message
  const userMsg = {
    role: "user",
    text,
    time: new Date().toISOString(),
    ephemeral: !panel._agentMemory,
    images: images.map((i) => i.thumb).filter(Boolean),
    files: files.map((f) => ({ name: f.name, size: f.size, ext: f.ext })),
  };
  panel._agentChat.messages = [...(panel._agentChat.messages || []), userMsg];
  panel._agentStreaming = true;
  panel._agentStreamText = "";
  panel._renderMain();
  scrollAgentBottom(panel);

  const payload = {
    type: "ai_plugin/agent/send",
    chat_id: panel._agentChat.id,
    entry_id: panel._entryId,
    text,
    memory: panel._agentMemory,
    language: panel._hass.language,
    images,
    files: files.map((f) => ({ name: f.name, content: f.content, size: f.size })),
  };

  try {
    const unsub = await panel._hass.connection.subscribeMessage((ev) => {
      if (!ev) return;
      if (ev.event === "chat_updated" && ev.chat) {
        upsertAgentSummary(panel, ev.chat);
        if (panel._agentChat && panel._agentChat.id === ev.chat.id) {
          panel._agentChat.title = ev.chat.title;
        }
        updateAgentHeaderTitle(panel);
        renderAgentSidebarOnly(panel);
      } else if (ev.event === "delta") {
        panel._agentStreamText += ev.text || "";
        const el = panel.shadowRoot.getElementById("ag-stream-body");
        if (el) {
          el.innerHTML = `${renderMarkdown(panel, panel._agentStreamText)}<span class="acursor"></span>`;
          scrollAgentBottom(panel, true);
        }
      } else if (ev.event === "done") {
        stopAgentStream(panel);
        if (ev.message && panel._agentChat) {
          panel._agentChat.messages = [...(panel._agentChat.messages || []), ev.message];
        }
        if (ev.chat) {
          upsertAgentSummary(panel, ev.chat);
          if (panel._agentChat && panel._agentChat.id === ev.chat.id) {
            panel._agentChat.title = ev.chat.title;
          }
        }
        panel._renderMain();
        scrollAgentBottom(panel);
        panel.shadowRoot.getElementById("ag-input")?.focus();
      } else if (ev.event === "error") {
        stopAgentStream(panel);
        panel._toast(ev.error || panel._t("Fehler bei der Antwort.", "Reply failed."), true);
        panel._renderMain();
      }
    }, payload);
    panel._agentUnsub = unsub;
  } catch (e) {
    stopAgentStream(panel);
    panel._toast(`Agent: ${e.message || e}`, true);
    panel._renderMain();
  }
}

export function upsertAgentSummary(panel, summary) {
  const idx = panel._agentChats.findIndex((c) => c.id === summary.id);
  if (idx >= 0) panel._agentChats.splice(idx, 1);
  panel._agentChats.unshift(summary);
}

export function updateAgentHeaderTitle(panel) {
  const el = panel.shadowRoot.getElementById("ag-title");
  if (el && panel._agentChat) el.textContent = panel._agentChat.title;
}

export function renderAgentSidebarOnly(panel) {
  const el = panel.shadowRoot.getElementById("ag-chat-list");
  if (el) el.innerHTML = agentChatListHtml(panel);
}

export function scrollAgentBottom(panel, onlyIfNear = false) {
  requestAnimationFrame(() => {
    const box = panel.shadowRoot.getElementById("ag-msgs");
    if (!box) return;
    if (onlyIfNear) {
      const dist = box.scrollHeight - box.scrollTop - box.clientHeight;
      if (dist > 140) return;
    }
    box.scrollTop = box.scrollHeight;
  });
}

// ── File & Image Attachments ───────────────────────────────────────────────

export async function handleUploadFiles(panel, fileList) {
  const files = Array.from(fileList || []);
  if (!files.length) return;
  for (const file of files) {
    if (file.type && file.type.startsWith("image/")) {
      if (panel._agentPendingImgs.length >= 4) {
        panel._toast(panel._t("Maximal 4 Bilder pro Nachricht.", "Maximum 4 images per message."), true);
        continue;
      }
      try {
        const compressed = await compressImage(file);
        panel._agentPendingImgs.push(compressed);
      } catch (_e) {
        panel._toast(panel._t("Bild konnte nicht gelesen werden.", "Could not read image."), true);
      }
    } else {
      if (panel._agentPendingFiles.length >= 5) {
        panel._toast(panel._t("Maximal 5 Dateien pro Nachricht.", "Maximum 5 files per message."), true);
        continue;
      }
      if (file.size > 512 * 1024) {
        panel._toast(
          panel._t(`${file.name} ist größer als 512 KB.`, `${file.name} exceeds 512 KB.`),
          true
        );
        continue;
      }
      try {
        const content = await file.text();
        if (content.includes("\u0000")) {
          panel._toast(
            panel._t(
              `${file.name} scheint eine Binärdatei zu sein — nur Text/Skripte oder Bilder werden unterstützt.`,
              `${file.name} looks like a binary file — only text/scripts or images are supported.`
            ),
            true
          );
          continue;
        }
        const ext = (file.name.split(".").pop() || "").toLowerCase();
        panel._agentPendingFiles.push({
          name: file.name,
          content,
          size: file.size,
          ext,
        });
      } catch (_e) {
        panel._toast(
          panel._t(`Datei ${file.name} konnte nicht gelesen werden.`, `Could not read ${file.name}.`),
          true
        );
      }
    }
  }
  renderPendingAttachmentsOnly(panel);
}

export function renderPendingAttachmentsOnly(panel) {
  const slot = panel.shadowRoot.getElementById("ag-attach-strip");
  if (!slot) return;
  slot.innerHTML = pendingAttachmentsHtml(panel);
}

export function pendingAttachmentsHtml(panel) {
  if (!panel._agentPendingImgs.length && !panel._agentPendingFiles.length) return "";
  const imgs = panel._agentPendingImgs
    .map(
      (img, i) => `<div class="img-thumb"><img src="${img.thumb}" alt="upload"><button type="button" data-act="ag-img-rm" data-i="${i}" title="${panel._t("Entfernen", "Remove")}">×</button></div>`
    )
    .join("");
  const files = panel._agentPendingFiles
    .map(
      (f, i) => `<div class="file-chip">${icon("M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8zM14 2v6h6", 14)}<span class="fname" title="${esc(f.name)}">${esc(f.name)}</span><small>${esc(fmtBytes(f.size))}</small><button type="button" data-act="ag-file-rm" data-i="${i}" title="${panel._t("Entfernen", "Remove")}">×</button></div>`
    )
    .join("");
  return `<div class="attach-strip">${imgs}${files}</div>`;
}

// ── Markdown Renderer ──────────────────────────────────────────────────────

export function renderMarkdown(panel, raw) {
  const src = String(raw || "");
  const parts = [];
  const re = /```([a-zA-Z0-9_+-]*)\n?([\s\S]*?)```/g;
  let last = 0;
  let m;
  while ((m = re.exec(src)) !== null) {
    if (m.index > last) parts.push({ type: "text", val: src.slice(last, m.index) });
    parts.push({ type: "code", lang: m[1] || "code", val: m[2].replace(/\n$/, "") });
    last = re.lastIndex;
  }
  if (last < src.length) parts.push({ type: "text", val: src.slice(last) });

  return parts
    .map((p) => {
      if (p.type === "code") {
        const idx = panel._codeBlocks.push(p.val) - 1;
        return `<div class="codeblk"><div class="codehead"><span>${esc(p.lang)}</span><button type="button" class="btn ghost sm" data-act="copy-code" data-idx="${idx}">${panel._t("Kopieren", "Copy")}</button></div><pre><code>${esc(p.val)}</code></pre></div>`;
      }
      const safe = esc(p.val)
        .replace(/`([^`\n]+)`/g, '<code class="inline">$1</code>')
        .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
        .replace(/\*([^*\n]+)\*/g, "<em>$1</em>");
      return safe
        .split(/\n{2,}/)
        .map((para) => `<p>${para.replace(/\n/g, "<br>")}</p>`)
        .join("");
    })
    .join("");
}

// ── Agent Workspace View ───────────────────────────────────────────────────

export function viewAgent(panel) {
  const isDe = panel._isDe();
  const chat = panel._agentChat;
  const msgs = chat?.messages || [];
  const activeEntry = panel._entries.find((e) => e.entry_id === panel._entryId);
  const modelLabel = panel._status?.model || activeEntry?.model || "";

  const msgHtml = msgs
    .map((m) => {
      const imgs = (m.images || []).length
        ? `<div class="amsg-imgs">${m.images.map((src) => `<img src="${src}" alt="attachment">`).join("")}</div>`
        : "";
      const files = (m.files || []).length
        ? `<div class="amsg-files">${m.files
            .map(
              (f) => `<span class="file-badge">${icon("M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8zM14 2v6h6", 13)}<span>${esc(f.name)}</span>${f.size ? `<small>${esc(fmtBytes(f.size))}</small>` : ""}</span>`
            )
            .join("")}</div>`
        : "";
      if (m.role === "user") {
        return `<div class="amsg user">
          <div class="abubble">${imgs}${files}${esc(m.text || "")}</div>
          <div class="ameta">
            ${m.ephemeral ? `<span class="chip a">[Chat]</span>` : ""}
            <span>${esc(ago(m.time, isDe))}</span>
          </div>
        </div>`;
      }
      const tools = (m.tools || []).map((x) => `<span class="chip">${esc(x)}</span>`).join("");
      const sgs = (m.safeguards || []).map((x) => `<span class="chip a">⚠ ${esc(x)}</span>`).join("");
      return `<div class="amsg assistant">
        <div class="abubble">${renderMarkdown(panel, m.text || "")}</div>
        <div class="ameta">
          ${m.seconds != null ? `<span>${esc(m.seconds)}s</span>` : ""}
          ${m.ephemeral ? `<span class="chip a">[Chat]</span>` : ""}
          ${tools}${sgs}
        </div>
      </div>`;
    })
    .join("");

  const streamHtml = panel._agentStreaming
    ? `<div class="amsg assistant">
        <div class="abubble" id="ag-stream-body">${panel._agentStreamText ? renderMarkdown(panel, panel._agentStreamText) : `<span class="small">${panel._t("Denkt nach…", "Thinking…")}</span>`}<span class="acursor"></span></div>
      </div>`
    : "";

  return `
    <div class="agent-shell ${panel._agentSideOpen ? "side-open" : ""}">
      <aside class="agent-side">
        <div class="agent-side-head">
          <button type="button" class="btn" style="width:100%;" data-act="ag-new">+ ${panel._t("Neuer Chat", "New Chat")}</button>
        </div>
        <div class="agent-chat-list" id="ag-chat-list">${agentChatListHtml(panel)}</div>
      </aside>

      <section class="agent-main">
        <div class="agent-top">
          <button type="button" class="btn ghost sm agent-side-toggle" data-act="ag-side">${icon("M3 6h18M3 12h18M3 18h18", 15)}</button>
          <div class="agent-title-wrap">
            <div class="agent-title" id="ag-title">${esc(chat?.title || panel._t("Neuer Chat", "New Chat"))}</div>
            ${chat?.id ? `<button type="button" class="x edit" data-act="ag-rename" data-id="${esc(chat.id)}" title="${panel._t("Chat umbenennen", "Rename chat")}">✎</button>` : ""}
          </div>
          ${modelLabel ? `<span class="chip x">${esc(modelLabel)}</span>` : ""}
          <label class="mem-pill ${panel._agentMemory ? "" : "off"}" title="${panel._t(
            "An: Gespräch wird normal ins Tagebuch archiviert. Aus: sendet [Chat]-Präfix (flüchtig für AI Core).",
            "On: archived normally to diary. Off: prepends [Chat] prefix (ephemeral for AI Core)."
          )}">
            <span>${panel._agentMemory ? panel._t("Gedächtnis", "Memory") : "[Chat]"}</span>
            <span class="switch"><input type="checkbox" id="ag-mem-toggle" ${panel._agentMemory ? "checked" : ""}><i></i></span>
          </label>
          <button type="button" class="btn ghost sm" data-act="ag-settings" title="${panel._t("Chat-Speicher & Limits", "Chat storage & limits")}">${icon("M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z", 14)}</button>
        </div>

        <div class="agent-msgs" id="ag-msgs">
          ${msgs.length || panel._agentStreaming
            ? `${msgHtml}${streamHtml}`
            : `<div class="agent-empty">
                <h3>${esc(activeEntry?.title || "Agent")}</h3>
                <div>${panel._t(
                  "Mehrzeiliger Chat direkt über dein AI Plugin — inkl. Smart-Home-Tools, Bildanalyse, Skript-Upload und Code-Formatierung.",
                  "Multiline chat powered directly by your AI Plugin — with smart-home tools, vision, script uploads, and code formatting."
                )}</div>
                <div class="small">${panel._t(
                  "Tipp: Bilder oder Skripte (.yaml, .py, .sh, .json, .txt) per Button, Drag & Drop oder Strg+V anhängen.",
                  "Tip: attach images or scripts (.yaml, .py, .sh, .json, .txt) via button, drag & drop, or Ctrl+V."
                )}</div>
              </div>`}
        </div>

        <div class="agent-comp">
          <div id="ag-attach-strip">${pendingAttachmentsHtml(panel)}</div>
          <textarea id="ag-input" rows="2" placeholder="${panel._t("Nachricht schreiben… (Enter sendet · Shift+Enter neue Zeile)", "Write a message… (Enter to send · Shift+Enter for newline)")}">${esc(panel._agentDraft)}</textarea>
          <input type="file" id="ag-file" accept="image/*,.yaml,.yml,.py,.js,.mjs,.ts,.tsx,.jsx,.json,.sh,.bash,.zsh,.ps1,.txt,.md,.log,.csv,.xml,.toml,.ini,.cfg,.conf,.sql,.html,.css" multiple style="display:none;">
          <div class="agent-bar">
            <button type="button" class="btn ghost sm" data-act="ag-img-pick" ${panel._agentStreaming ? "disabled" : ""}>${icon("M21.44 11.05l-9.19 9.19a6 6 0 01-8.49-8.49l9.19-9.19a4 4 0 015.66 5.66l-9.2 9.19a2 2 0 01-2.83-2.83l8.49-8.48", 14)}${panel._t("Datei / Bild", "File / Image")}</button>
            <span class="agent-hint">${panel._t("Strg+V oder Drag & Drop", "Ctrl+V or drag & drop")}</span>
            <div class="hspace"></div>
            ${panel._agentStreaming
              ? `<button type="button" class="btn danger sm" data-act="ag-stop">${panel._t("Stopp", "Stop")}</button>`
              : `<button type="button" class="btn sm" data-act="ag-send">${panel._t("Senden", "Send")}</button>`}
          </div>
        </div>
      </section>
    </div>`;
}

export function agentChatListHtml(panel) {
  const isDe = panel._isDe();
  if (!panel._agentChats.length) {
    return `<div class="empty">${panel._t("Noch keine Chats", "No chats yet")}</div>`;
  }
  return panel._agentChats
    .map(
      (c) => `<div class="achat-row ${panel._agentChat?.id === c.id ? "on" : ""}" data-act="ag-select" data-id="${esc(c.id)}">
        <div class="achat-info">
          <div class="achat-title">${esc(c.title)}</div>
          <div class="achat-sub">
            <span>${esc(ago(c.updated_at, isDe))}</span>
            ${c.memory === false ? `<span style="color:var(--amber);">[Chat]</span>` : ""}
          </div>
        </div>
        <button type="button" class="x edit achat-act" data-act="ag-rename" data-id="${esc(c.id)}" title="${panel._t("Umbenennen", "Rename")}">✎</button>
        <button type="button" class="x achat-act" data-act="ag-del" data-id="${esc(c.id)}" title="${panel._t("Löschen", "Delete")}">×</button>
      </div>`
    )
    .join("");
}

// ── Agent Event Dispatchers ────────────────────────────────────────────────

export function handleAgentKeyDown(panel, e) {
  if (e.target.id === "rename-input") {
    if (e.key === "Enter") {
      e.preventDefault();
      submitRenameModal(panel);
    } else if (e.key === "Escape") {
      e.preventDefault();
      closeRenameModal(panel);
    }
    return true;
  }
  if (e.target.id === "ag-set-max-chats" || e.target.id === "ag-set-max-messages") {
    if (e.key === "Enter") {
      e.preventDefault();
      submitAgentSettingsModal(panel);
    } else if (e.key === "Escape") {
      e.preventDefault();
      closeAgentSettingsModal(panel);
    }
    return true;
  }
  if (e.target.id === "ag-input" && e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    sendAgentMessage(panel);
    return true;
  }
  return false;
}

export function handleAgentInput(panel, t, isChange) {
  if (t.id === "ag-input") {
    panel._agentDraft = t.value;
    t.style.height = "auto";
    t.style.height = `${Math.min(210, Math.max(56, t.scrollHeight))}px`;
    return true;
  }
  if (t.id === "ag-set-max-chats") {
    updateAgentSettingsWarning(panel);
    return true;
  }
  if (t.id === "ag-file" && isChange) {
    if (t.files?.length) handleUploadFiles(panel, t.files);
    t.value = "";
    return true;
  }
  if (t.id === "ag-mem-toggle" && isChange) {
    panel._agentMemory = t.checked;
    if (panel._agentChat) {
      panel._agentChat.memory = panel._agentMemory;
      panel._ws("ai_plugin/agent/update", {
        chat_id: panel._agentChat.id,
        memory: panel._agentMemory,
      })
        .then((r) => {
          if (r?.chat) {
            upsertAgentSummary(panel, r.chat);
            renderAgentSidebarOnly(panel);
          }
        })
        .catch(() => {});
    }
    panel._renderMain();
    return true;
  }
  return false;
}

export async function handleAgentAction(panel, act, t, e) {
  if (act === "rename-save") {
    await submitRenameModal(panel);
    return true;
  }
  if (act === "rename-cancel") {
    closeRenameModal(panel);
    return true;
  }
  if (act === "ag-settings") {
    await openAgentSettingsModal(panel);
    return true;
  }
  if (act === "ag-settings-save") {
    await submitAgentSettingsModal(panel);
    return true;
  }
  if (act === "ag-settings-cancel") {
    closeAgentSettingsModal(panel);
    return true;
  }
  if (act === "toggle-agent") {
    if (panel._agentMode) closeAgentMode(panel);
    else await openAgentMode(panel);
    return true;
  }
  if (act === "ag-new") {
    await newAgentChat(panel);
    return true;
  }
  if (act === "ag-select") {
    await selectAgentChat(panel, t.dataset.id);
    return true;
  }
  if (act === "ag-rename") {
    e.stopPropagation();
    openRenameModal(panel, t.dataset.id);
    return true;
  }
  if (act === "ag-del") {
    e.stopPropagation();
    await deleteAgentChat(panel, t.dataset.id);
    return true;
  }
  if (act === "ag-side") {
    panel._agentSideOpen = !panel._agentSideOpen;
    panel._renderMain();
    return true;
  }
  if (act === "ag-img-pick") {
    panel.shadowRoot.getElementById("ag-file")?.click();
    return true;
  }
  if (act === "ag-img-rm") {
    panel._agentPendingImgs.splice(+t.dataset.i, 1);
    renderPendingAttachmentsOnly(panel);
    return true;
  }
  if (act === "ag-file-rm") {
    panel._agentPendingFiles.splice(+t.dataset.i, 1);
    renderPendingAttachmentsOnly(panel);
    return true;
  }
  if (act === "ag-send") {
    await sendAgentMessage(panel);
    return true;
  }
  if (act === "ag-stop") {
    stopAgentStream(panel);
    panel._toast(panel._t("Generierung gestoppt.", "Generation stopped."));
    panel._renderMain();
    return true;
  }
  if (act === "copy-code") {
    const code = panel._codeBlocks[+t.dataset.idx];
    if (code !== undefined) {
      const ok = await copyText(code);
      panel._toast(
        ok ? panel._t("Code kopiert!", "Code copied!") : panel._t("Kopieren fehlgeschlagen.", "Copy failed."),
        !ok
      );
    }
    return true;
  }
  return false;
}