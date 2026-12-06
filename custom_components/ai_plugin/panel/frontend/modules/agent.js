/*
 * AI Studio — AI Agent / Chat Workspace Module
 */

import {
  MAX_CHAT_IMAGES,
  MAX_CHAT_FILES,
  esc,
  renderMarkdown,
  formatBytes,
  readFileAsText,
  isImageFile,
  resizeImageFile,
  timeAgo,
  short,
  strOf,
  arrOf
} from "./utils.js";

export function initAgentState(panel) {
  if (panel.agentChats === undefined) panel.agentChats = [];
  if (panel.agentChat === undefined) panel.agentChat = null;
  if (panel.agentActiveId === undefined) panel.agentActiveId = null;
  if (panel.agentMemory === undefined) panel.agentMemory = true;
  if (panel.agentInput === undefined) panel.agentInput = "";
  if (panel.agentImages === undefined) panel.agentImages = [];
  if (panel.agentFiles === undefined) panel.agentFiles = [];
  if (panel.agentStreaming === undefined) panel.agentStreaming = false;
  if (panel.agentStreamText === undefined) panel.agentStreamText = "";
  if (panel.agentStreamStatus === undefined) panel.agentStreamStatus = "";
  if (panel.agentSideOpen === undefined) panel.agentSideOpen = false;
  if (panel.agentDragOver === undefined) panel.agentDragOver = false;
  if (panel._agentUnsub === undefined) panel._agentUnsub = null;
}

export async function loadAgentChats(panel, preferredId = null) {
  initAgentState(panel);
  try {
    const [listRes, cfgRes] = await Promise.all([
      panel._ws("ai_plugin/agent/list", {}),
      panel._ws("ai_plugin/agent/settings/get", {}).catch(() => null)
    ]);
    panel.agentChats = arrOf(listRes?.chats);
    if (cfgRes && typeof cfgRes.memory_enabled === "boolean") {
      panel.agentMemory = cfgRes.memory_enabled;
    }
    const targetId = preferredId || panel.agentActiveId || panel.agentChats[0]?.id || null;
    if (targetId) {
      await selectAgentChat(panel, targetId, false);
    } else {
      panel.agentActiveId = null;
      panel.agentChat = null;
    }
  } catch (err) {
    panel.toast(err?.message || String(err), true);
  }
  panel.render();
}

export async function selectAgentChat(panel, chatId, doRender = true) {
  initAgentState(panel);
  if (!chatId) return;
  try {
    const res = await panel._ws("ai_plugin/agent/get", { chat_id: chatId });
    if (res?.chat) {
      panel.agentChat = res.chat;
      panel.agentActiveId = res.chat.id;
      if (typeof res.chat.memory_enabled === "boolean") {
        panel.agentMemory = res.chat.memory_enabled;
      }
      panel.agentSideOpen = false;
    }
  } catch (err) {
    panel.toast(err?.message || String(err), true);
  }
  if (doRender) {
    panel.render();
    scrollAgentBottom(panel);
  }
}

export async function createNewAgentChat(panel) {
  initAgentState(panel);
  if (panel.agentStreaming) return;
  try {
    const res = await panel._ws("ai_plugin/agent/new", {
      memory_enabled: Boolean(panel.agentMemory)
    });
    if (res?.chat) {
      panel.agentChat = res.chat;
      panel.agentActiveId = res.chat.id;
      panel.agentChats = [res.chat, ...panel.agentChats.filter((c) => c.id !== res.chat.id)];
      panel.agentSideOpen = false;
      panel.render();
    }
  } catch (err) {
    panel.toast(err?.message || String(err), true);
  }
}

export async function renameAgentChat(panel, chatId) {
  initAgentState(panel);
  const current =
    panel.agentChats.find((c) => c.id === chatId)?.title ||
    (panel.agentChat?.id === chatId ? panel.agentChat.title : "");
  const next = window.prompt(panel.t("agentRename"), current || "");
  if (next == null || !next.trim()) return;
  try {
    const res = await panel._ws("ai_plugin/agent/rename", {
      chat_id: chatId,
      title: next.trim()
    });
    const title = res?.title || next.trim();
    panel.agentChats = panel.agentChats.map((c) => (c.id === chatId ? { ...c, title } : c));
    if (panel.agentChat?.id === chatId) {
      panel.agentChat = { ...panel.agentChat, title };
    }
    panel.render();
  } catch (err) {
    panel.toast(err?.message || String(err), true);
  }
}

export async function deleteAgentChat(panel, chatId) {
  initAgentState(panel);
  const ok = await panel.confirm(panel.t("agentDeleteChat"), panel.t("agentDeleteChatMsg"));
  if (!ok) return;
  try {
    await panel._ws("ai_plugin/agent/delete", { chat_id: chatId });
    panel.agentChats = panel.agentChats.filter((c) => c.id !== chatId);
    if (panel.agentActiveId === chatId) {
      const next = panel.agentChats[0]?.id || null;
      if (next) {
        await selectAgentChat(panel, next, false);
      } else {
        panel.agentActiveId = null;
        panel.agentChat = null;
      }
    }
    panel.render();
  } catch (err) {
    panel.toast(err?.message || String(err), true);
  }
}

export async function toggleAgentMemory(panel, enabled) {
  initAgentState(panel);
  panel.agentMemory = Boolean(enabled);
  try {
    await panel._ws("ai_plugin/agent/settings/set", { memory_enabled: panel.agentMemory });
    if (panel.agentActiveId) {
      await panel._ws("ai_plugin/agent/set_memory", {
        chat_id: panel.agentActiveId,
        memory_enabled: panel.agentMemory
      });
      if (panel.agentChat) {
        panel.agentChat = { ...panel.agentChat, memory_enabled: panel.agentMemory };
      }
    }
  } catch (err) {
    panel.toast(err?.message || String(err), true);
  }
  panel.render();
}

export async function handleAgentFiles(panel, fileList) {
  initAgentState(panel);
  const files = Array.from(fileList || []);
  if (!files.length) return;

  let skipped = false;
  let truncatedAny = false;

  for (const file of files) {
    if (isImageFile(file)) {
      if (panel.agentImages.length >= MAX_CHAT_IMAGES) {
        panel.toast(panel.t("agentImgLimit"), true);
        continue;
      }
      try {
        const img = await resizeImageFile(file);
        panel.agentImages = [...panel.agentImages, img];
      } catch {
        skipped = true;
      }
    } else {
      if (panel.agentFiles.length >= MAX_CHAT_FILES) {
        panel.toast(panel.t("agentFileLimit"), true);
        continue;
      }
      try {
        const doc = await readFileAsText(file);
        if (doc.truncated) truncatedAny = true;
        panel.agentFiles = [...panel.agentFiles, doc];
      } catch {
        skipped = true;
      }
    }
  }

  if (skipped) panel.toast(panel.t("agentFileUnsupported"), true);
  if (truncatedAny) panel.toast(panel.t("agentFileTooLarge"));
  panel.render();
}

export async function stopAgentMessage(panel) {
  initAgentState(panel);
  if (typeof panel._agentUnsub === "function") {
    try {
      panel._agentUnsub();
    } catch {
      // ignore
    }
    panel._agentUnsub = null;
  }
  if (panel.agentActiveId) {
    try {
      await panel._ws("ai_plugin/agent/stop", { chat_id: panel.agentActiveId });
    } catch {
      // ignore
    }
  }
  panel.agentStreaming = false;
  panel.agentStreamStatus = "";
  panel.render();
}

export async function sendAgentMessage(panel) {
  initAgentState(panel);
  if (panel.agentStreaming) return;

  const text = strOf(panel.agentInput).trim();
  const images = [...panel.agentImages];
  const files = [...panel.agentFiles];
  if (!text && !images.length && !files.length) return;

  const userName = panel.hass?.user?.name || "User";
  const userId = panel.hass?.user?.id || "ha_user";

  const optimisticUserMsg = {
    role: "user",
    content: text,
    images: images.map((im) => im.dataUrl),
    files: files.map((f) => ({ name: f.name, size: f.size })),
    ts: new Date().toISOString()
  };

  if (!panel.agentChat) {
    panel.agentChat = {
      id: panel.agentActiveId || "pending",
      title: short(text || files[0]?.name || "Chat", 36),
      memory_enabled: panel.agentMemory,
      messages: []
    };
  }

  panel.agentChat = {
    ...panel.agentChat,
    messages: [...arrOf(panel.agentChat.messages), optimisticUserMsg]
  };

  panel.agentInput = "";
  panel.agentImages = [];
  panel.agentFiles = [];
  panel.agentStreaming = true;
  panel.agentStreamText = "";
  panel.agentStreamStatus = "";
  panel.render();
  scrollAgentBottom(panel);

  const payload = {
    type: "ai_plugin/agent/chat",
    message: text,
    memory_enabled: Boolean(panel.agentMemory),
    user_id: userId,
    user_name: userName,
    stream: true
  };
  if (panel.entryId) payload.entry_id = panel.entryId;
  if (panel.agentActiveId && panel.agentActiveId !== "pending") {
    payload.chat_id = panel.agentActiveId;
  }
  if (images.length) {
    payload.images = images.map((im) => ({
      data: im.base64,
      mime: im.mime,
      name: im.name
    }));
  }
  if (files.length) {
    payload.files = files.map((f) => ({
      name: f.name,
      content: f.content,
      size: f.size
    }));
  }

  try {
    const unsub = await panel.hass.connection.subscribeMessage((ev) => {
      if (!ev || typeof ev !== "object") return;
      if (ev.type === "start") {
        if (ev.chat_id) {
          panel.agentActiveId = ev.chat_id;
          if (panel.agentChat) {
            panel.agentChat = {
              ...panel.agentChat,
              id: ev.chat_id,
              title: ev.title || panel.agentChat.title
            };
          }
        }
      } else if (ev.type === "status") {
        panel.agentStreamStatus = strOf(ev.status);
        updateStreamDom(panel);
      } else if (ev.type === "token") {
        panel.agentStreamText += strOf(ev.token);
        updateStreamDom(panel);
      } else if (ev.type === "done") {
        panel.agentStreaming = false;
        panel.agentStreamStatus = "";
        if (typeof panel._agentUnsub === "function") {
          try {
            panel._agentUnsub();
          } catch {
            // ignore
          }
          panel._agentUnsub = null;
        }
        const finalReply = strOf(ev.reply, panel.agentStreamText);
        panel.agentStreamText = "";
        const assistantMsg = {
          role: "assistant",
          content: finalReply,
          model: ev.model,
          tools_used: ev.tools_used,
          latency_ms: ev.latency_ms,
          ts: new Date().toISOString()
        };
        if (ev.chat_id) panel.agentActiveId = ev.chat_id;
        if (panel.agentChat) {
          panel.agentChat = {
            ...panel.agentChat,
            id: ev.chat_id || panel.agentChat.id,
            title: ev.title || panel.agentChat.title,
            messages: [...arrOf(panel.agentChat.messages), assistantMsg]
          };
        }
        panel.render();
        scrollAgentBottom(panel);
        loadAgentChats(panel, panel.agentActiveId);
      } else if (ev.type === "error") {
        panel.agentStreaming = false;
        panel.agentStreamStatus = "";
        panel.agentStreamText = "";
        if (typeof panel._agentUnsub === "function") {
          try {
            panel._agentUnsub();
          } catch {
            // ignore
          }
          panel._agentUnsub = null;
        }
        panel.toast(strOf(ev.error, "Agent error"), true);
        panel.render();
      }
    }, payload);
    panel._agentUnsub = unsub;
  } catch (err) {
    panel.agentStreaming = false;
    panel.agentStreamStatus = "";
    panel.agentStreamText = "";
    panel.toast(err?.message || String(err), true);
    panel.render();
  }
}

function updateStreamDom(panel) {
  const box = panel.shadowRoot?.getElementById("agent-stream-bubble");
  if (!box) {
    panel.render();
    scrollAgentBottom(panel);
    return;
  }
  const statusHtml = panel.agentStreamStatus
    ? `<div class="small" style="margin-bottom:6px;color:var(--cyan)">⚙ ${esc(panel.agentStreamStatus)}</div>`
    : "";
  const bodyHtml = panel.agentStreamText
    ? `${renderMarkdown(panel.agentStreamText)}<span class="acursor"></span>`
    : `<span class="small">${esc(panel.t("agentThinking"))}</span><span class="acursor"></span>`;
  box.innerHTML = `${statusHtml}${bodyHtml}`;
  scrollAgentBottom(panel);
}

export function scrollAgentBottom(panel) {
  requestAnimationFrame(() => {
    const el = panel.shadowRoot?.getElementById("agent-msgs");
    if (el) el.scrollTop = el.scrollHeight;
  });
}

export function renderAgentWorkspace(panel) {
  initAgentState(panel);
  const chats = arrOf(panel.agentChats);
  const chat = panel.agentChat;
  const msgs = arrOf(chat?.messages);
  const title = chat?.title || panel.t("agentTitle");
  const memOn = Boolean(panel.agentMemory);

  return `
    <div class="agent-shell ${panel.agentSideOpen ? "side-open" : ""}">
      <aside class="agent-side">
        <div class="agent-side-head">
          <button type="button" class="btn" style="width:100%" data-act="agent-new" ${panel.agentStreaming ? "disabled" : ""}>
            ${esc(panel.t("agentNewChat"))}
          </button>
        </div>
        <div class="agent-chat-list">
          ${
            chats.length
              ? chats
                  .map((c) => {
                    const active = c.id === panel.agentActiveId;
                    return `<div class="achat-row ${active ? "on" : ""}" data-agent-select="${esc(c.id)}">
                      <div class="achat-info">
                        <div class="achat-title">${esc(c.title || "Chat")}</div>
                        <div class="achat-sub">
                          <span>${esc(timeAgo(c.updated_at || c.created_at, panel.lang))}</span>
                          ${c.memory_enabled === false ? `<span title="Temp">⚡</span>` : ""}
                        </div>
                      </div>
                      <button type="button" class="x edit achat-act" data-agent-rename="${esc(c.id)}" title="${esc(panel.t("agentRename"))}">✎</button>
                      <button type="button" class="x achat-act" data-agent-del="${esc(c.id)}" title="${esc(panel.t("agentDeleteChat"))}">×</button>
                    </div>`;
                  })
                  .join("")
              : `<div class="empty">${esc(panel.t("empty"))}</div>`
          }
        </div>
      </aside>

      <section class="agent-main ${panel.agentDragOver ? "drag-over" : ""}" id="agent-dropzone">
        <div class="agent-top">
          <button type="button" class="btn ghost sm agent-side-toggle" data-act="agent-side">☰ ${esc(panel.t("agentChats"))}</button>
          <div class="agent-title-wrap">
            <span class="agent-title">${esc(title)}</span>
            ${
              panel.agentActiveId && panel.agentActiveId !== "pending"
                ? `<button type="button" class="x edit" data-agent-rename="${esc(panel.agentActiveId)}" title="${esc(panel.t("agentRename"))}">✎</button>`
                : ""
            }
          </div>
          <label class="mem-pill ${memOn ? "" : "off"}" title="${esc(panel.t("agentMemTip"))}">
            <span>${esc(memOn ? panel.t("agentMemOn") : panel.t("agentMemOff"))}</span>
            <span class="switch">
              <input type="checkbox" id="agent-mem-toggle" ${memOn ? "checked" : ""}>
              <i></i>
            </span>
          </label>
        </div>

        <div class="agent-msgs" id="agent-msgs">
          ${
            !msgs.length && !panel.agentStreaming
              ? `<div class="agent-empty">
                  <h3>${esc(panel.t("agentEmptyTitle"))}</h3>
                  <div>${esc(panel.t("agentEmptySub"))}</div>
                </div>`
              : msgs
                  .map((m) => {
                    const isUser = m.role === "user";
                    const imgs = arrOf(m.images);
                    const files = arrOf(m.files);
                    const tools = arrOf(m.tools_used);
                    return `<div class="amsg ${isUser ? "user" : "assistant"}">
                      <div class="abubble">
                        ${
                          imgs.length
                            ? `<div class="amsg-imgs">${imgs
                                .map((src) => {
                                  const url = typeof src === "string" ? src : src.dataUrl || "";
                                  return url ? `<img src="${esc(url)}" alt="attachment">` : "";
                                })
                                .join("")}</div>`
                            : ""
                        }
                        ${
                          files.length
                            ? `<div class="amsg-files">${files
                                .map(
                                  (f) =>
                                    `<span class="file-badge">📄 ${esc(f.name)} ${f.size ? `<small>(${esc(formatBytes(f.size))})</small>` : ""}</span>`
                                )
                                .join("")}</div>`
                            : ""
                        }
                        ${isUser ? esc(strOf(m.content)) : renderMarkdown(strOf(m.content))}
                      </div>
                      <div class="ameta">
                        ${m.ts ? `<span>${esc(timeAgo(m.ts, panel.lang))}</span>` : ""}
                        ${m.model ? `<span class="chip v">${esc(short(m.model, 24))}</span>` : ""}
                        ${m.latency_ms != null ? `<span class="chip">${Math.round(m.latency_ms)} ms</span>` : ""}
                        ${tools.map((tl) => `<span class="chip g">⚙ ${esc(tl)}</span>`).join("")}
                      </div>
                    </div>`;
                  })
                  .join("")
          }

          ${
            panel.agentStreaming
              ? `<div class="amsg assistant">
                  <div class="abubble" id="agent-stream-bubble">
                    ${
                      panel.agentStreamStatus
                        ? `<div class="small" style="margin-bottom:6px;color:var(--cyan)">⚙ ${esc(panel.agentStreamStatus)}</div>`
                        : ""
                    }
                    ${
                      panel.agentStreamText
                        ? `${renderMarkdown(panel.agentStreamText)}<span class="acursor"></span>`
                        : `<span class="small">${esc(panel.t("agentThinking"))}</span><span class="acursor"></span>`
                    }
                  </div>
                </div>`
              : ""
          }
        </div>

        <div class="agent-comp">
          ${
            panel.agentImages.length || panel.agentFiles.length
              ? `<div class="attach-strip">
                  ${panel.agentImages
                    .map(
                      (im, idx) => `<div class="img-thumb">
                        <img src="${esc(im.dataUrl)}" alt="${esc(im.name)}">
                        <button type="button" data-agent-rm-img="${idx}" title="${esc(panel.t("delete"))}">×</button>
                      </div>`
                    )
                    .join("")}
                  ${panel.agentFiles
                    .map(
                      (f, idx) => `<div class="file-chip">
                        <span>📄</span>
                        <span class="fname" title="${esc(f.name)}">${esc(f.name)}</span>
                        <small>${esc(formatBytes(f.size))}</small>
                        <button type="button" data-agent-rm-file="${idx}" title="${esc(panel.t("delete"))}">×</button>
                      </div>`
                    )
                    .join("")}
                </div>`
              : ""
          }
          <textarea
            id="agent-input"
            rows="2"
            placeholder="${esc(panel.t("agentPlaceholder"))}"
            ${panel.agentStreaming ? "disabled" : ""}
          >${esc(strOf(panel.agentInput))}</textarea>
          <div class="agent-bar">
            <button type="button" class="btn ghost sm" data-act="agent-attach" ${panel.agentStreaming ? "disabled" : ""}>
              📎 ${esc(panel.t("agentAttach"))}
            </button>
            <input type="file" id="agent-file-input" multiple style="display:none">
            <span class="agent-hint">${panel.lang === "de" ? "Enter = Senden • Shift+Enter = Umbruch" : "Enter = Send • Shift+Enter = Newline"}</span>
            <div class="hspace"></div>
            ${
              panel.agentStreaming
                ? `<button type="button" class="btn danger" data-act="agent-stop">■ ${esc(panel.t("agentStop"))}</button>`
                : `<button type="button" class="btn mag" data-act="agent-send">${esc(panel.t("agentSend"))} ➤</button>`
            }
          </div>
        </div>
      </section>
    </div>
  `;
}