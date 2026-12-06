/*
 * AI Studio — Persistent Agent Chat, Streaming, Attachments & Modals
 */

import { esc, ago, fmtBytes, icon } from "./utils.js";

export const agentMethods = {
  async _openAgentMode() {
    this._agentMode = true;
    this.setAttribute("agent-mode", "");
    this._renderAgentButton();
    this._renderMain();
    if (!this._agentLoaded) {
      await this._loadAgentList(true);
    } else {
      this._scrollAgentBottom();
    }
  },

  _closeAgentMode() {
    this._agentMode = false;
    this.removeAttribute("agent-mode");
    this._renderAgentButton();
    this._render();
    this._loadTabData();
  },

  async _loadAgentList(openFirst = false) {
    try {
      const r = await this._ws("ai_plugin/agent/list");
      this._agentChats = r.chats || [];
      this._agentLoaded = true;
      if (openFirst && !this._agentChat && this._agentChats.length) {
        await this._selectAgentChat(this._agentChats[0].id);
        return;
      }
    } catch (e) {
      this._toast(`Agent: ${e.message || e}`, true);
    }
    if (this._agentMode) this._renderMain();
  },

  async _selectAgentChat(chatId) {
    this._stopAgentStream();
    try {
      const r = await this._ws("ai_plugin/agent/get", { chat_id: chatId });
      this._agentChat = r.chat;
      this._agentMemory = Boolean(r.chat?.memory ?? true);
      this._agentSideOpen = false;
      if (r.chat?.entry_id && this._entries.some((e) => e.entry_id === r.chat.entry_id && e.loaded)) {
        if (this._entryId !== r.chat.entry_id) {
          this._entryId = r.chat.entry_id;
          this._renderNav();
          this._loadStatus().then(() => this._renderHeaderStatus());
        }
      }
    } catch (e) {
      this._toast(`Agent: ${e.message || e}`, true);
    }
    if (this._agentMode) {
      this._renderMain();
      this._scrollAgentBottom();
    }
  },

  async _newAgentChat() {
    this._stopAgentStream();
    this._agentChat = null;
    this._agentPendingImgs = [];
    this._agentPendingFiles = [];
    this._agentSideOpen = false;
    this._renderMain();
    this.shadowRoot.getElementById("ag-input")?.focus();
  },

  async _deleteAgentChat(chatId) {
    const target = this._agentChats.find((c) => c.id === chatId);
    const ok = await this._confirm(
      this._t("Chat löschen?", "Delete chat?"),
      this._t(
        `"${target?.title || "Chat"}" dauerhaft aus Home Assistant entfernen?`,
        `Permanently delete "${target?.title || "Chat"}" from Home Assistant?`
      ),
      this._t("Löschen", "Delete"),
      true
    );
    if (!ok) return;
    try {
      await this._ws("ai_plugin/agent/delete", { chat_id: chatId });
      this._agentChats = this._agentChats.filter((c) => c.id !== chatId);
      if (this._agentChat?.id === chatId) {
        this._agentChat = null;
        if (this._agentChats.length) {
          await this._selectAgentChat(this._agentChats[0].id);
          return;
        }
      }
      this._renderMain();
    } catch (e) {
      this._toast(e.message || String(e), true);
    }
  },

  _stopAgentStream() {
    if (this._agentUnsub) {
      try {
        this._agentUnsub();
      } catch (_e) {
        /* ignore */
      }
      this._agentUnsub = null;
    }
    this._agentStreaming = false;
    this._agentStreamText = "";
  },

  async _sendAgentMessage() {
    if (this._agentStreaming) return;
    const inp = this.shadowRoot.getElementById("ag-input");
    const text = (inp ? inp.value : this._agentDraft).trim();
    const images = [...this._agentPendingImgs];
    const files = [...this._agentPendingFiles];
    if (!text && !images.length && !files.length) return;

    // Ensure persistent chat exists in HA SQLite storage
    if (!this._agentChat) {
      try {
        const created = await this._ws("ai_plugin/agent/create", {
          entry_id: this._entryId,
          memory: this._agentMemory,
        });
        this._agentChat = created.chat;
        this._upsertAgentSummary({
          id: created.chat.id,
          title: created.chat.title,
          entry_id: created.chat.entry_id,
          memory: created.chat.memory,
          updated_at: created.chat.updated_at,
          count: 0,
        });
      } catch (e) {
        this._toast(`Agent: ${e.message || e}`, true);
        return;
      }
    }

    // Clear composer immediately
    this._agentDraft = "";
    this._agentPendingImgs = [];
    this._agentPendingFiles = [];
    if (inp) {
      inp.value = "";
      inp.style.height = "auto";
    }

    // Optimistically show user message
    const userMsg = {
      role: "user",
      text,
      time: new Date().toISOString(),
      ephemeral: !this._agentMemory,
      images: images.map((i) => i.thumb).filter(Boolean),
      files: files.map((f) => ({ name: f.name, size: f.size, ext: f.ext })),
    };
    this._agentChat.messages = [...(this._agentChat.messages || []), userMsg];
    this._agentStreaming = true;
    this._agentStreamText = "";
    this._renderMain();
    this._scrollAgentBottom();

    const payload = {
      type: "ai_plugin/agent/send",
      chat_id: this._agentChat.id,
      entry_id: this._entryId,
      text,
      memory: this._agentMemory,
      language: this._hass.language,
      images,
      files: files.map((f) => ({ name: f.name, content: f.content, size: f.size })),
    };

    try {
      const unsub = await this._hass.connection.subscribeMessage((ev) => {
        if (!ev) return;
        if (ev.event === "chat_updated" && ev.chat) {
          this._upsertAgentSummary(ev.chat);
          if (this._agentChat && this._agentChat.id === ev.chat.id) {
            this._agentChat.title = ev.chat.title;
          }
          this._updateAgentHeaderTitle();
          this._renderAgentSidebarOnly();
        } else if (ev.event === "delta") {
          this._agentStreamText += ev.text || "";
          const el = this.shadowRoot.getElementById("ag-stream-body");
          if (el) {
            el.innerHTML = `${this._renderMarkdown(this._agentStreamText)}<span class="acursor"></span>`;
            this._scrollAgentBottom(true);
          }
        } else if (ev.event === "done") {
          this._stopAgentStream();
          if (ev.message && this._agentChat) {
            this._agentChat.messages = [...(this._agentChat.messages || []), ev.message];
          }
          if (ev.chat) {
            this._upsertAgentSummary(ev.chat);
            if (this._agentChat && this._agentChat.id === ev.chat.id) {
              this._agentChat.title = ev.chat.title;
            }
          }
          this._renderMain();
          this._scrollAgentBottom();
          this.shadowRoot.getElementById("ag-input")?.focus();
        } else if (ev.event === "error") {
          this._stopAgentStream();
          this._toast(ev.error || this._t("Fehler bei der Antwort.", "Reply failed."), true);
          this._renderMain();
        }
      }, payload);
      this._agentUnsub = unsub;
    } catch (e) {
      this._stopAgentStream();
      this._toast(`Agent: ${e.message || e}`, true);
      this._renderMain();
    }
  },

  _upsertAgentSummary(summary) {
    const idx = this._agentChats.findIndex((c) => c.id === summary.id);
    if (idx >= 0) this._agentChats.splice(idx, 1);
    this._agentChats.unshift(summary);
  },

  _updateAgentHeaderTitle() {
    const el = this.shadowRoot.getElementById("ag-title");
    if (el && this._agentChat) el.textContent = this._agentChat.title;
  },

  _renderAgentSidebarOnly() {
    const el = this.shadowRoot.getElementById("ag-chat-list");
    if (el) el.innerHTML = this._agentChatListHtml();
  },

  _scrollAgentBottom(onlyIfNear = false) {
    requestAnimationFrame(() => {
      const box = this.shadowRoot.getElementById("ag-msgs");
      if (!box) return;
      if (onlyIfNear) {
        const dist = box.scrollHeight - box.scrollTop - box.clientHeight;
        if (dist > 140) return;
      }
      box.scrollTop = box.scrollHeight;
    });
  },

  async _handleUploadFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    for (const file of files) {
      if (file.type && file.type.startsWith("image/")) {
        if (this._agentPendingImgs.length >= 4) {
          this._toast(this._t("Maximal 4 Bilder pro Nachricht.", "Maximum 4 images per message."), true);
          continue;
        }
        try {
          const compressed = await this._compressImage(file);
          this._agentPendingImgs.push(compressed);
        } catch (_e) {
          this._toast(this._t("Bild konnte nicht gelesen werden.", "Could not read image."), true);
        }
      } else {
        if (this._agentPendingFiles.length >= 5) {
          this._toast(this._t("Maximal 5 Dateien pro Nachricht.", "Maximum 5 files per message."), true);
          continue;
        }
        if (file.size > 512 * 1024) {
          this._toast(
            this._t(`${file.name} ist größer als 512 KB.`, `${file.name} exceeds 512 KB.`),
            true
          );
          continue;
        }
        try {
          const content = await file.text();
          if (content.includes("\u0000")) {
            this._toast(
              this._t(
                `${file.name} scheint eine Binärdatei zu sein — nur Text/Skripte oder Bilder werden unterstützt.`,
                `${file.name} looks like a binary file — only text/scripts or images are supported.`
              ),
              true
            );
            continue;
          }
          const ext = (file.name.split(".").pop() || "").toLowerCase();
          this._agentPendingFiles.push({
            name: file.name,
            content,
            size: file.size,
            ext,
          });
        } catch (_e) {
          this._toast(
            this._t(`Datei ${file.name} konnte nicht gelesen werden.`, `Could not read ${file.name}.`),
            true
          );
        }
      }
    }
    this._renderPendingAttachmentsOnly();
  },

  _compressImage(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = () => {
        const img = new Image();
        img.onerror = reject;
        img.onload = () => {
          const makeDataUrl = (maxSide, quality) => {
            let { width: w, height: h } = img;
            if (w > maxSide || h > maxSide) {
              const ratio = Math.min(maxSide / w, maxSide / h);
              w = Math.max(1, Math.round(w * ratio));
              h = Math.max(1, Math.round(h * ratio));
            }
            const c = document.createElement("canvas");
            c.width = w;
            c.height = h;
            c.getContext("2d").drawImage(img, 0, 0, w, h);
            return c.toDataURL("image/jpeg", quality);
          };
          const fullUrl = makeDataUrl(1280, 0.85);
          const thumbUrl = makeDataUrl(320, 0.72);
          resolve({
            mime_type: "image/jpeg",
            data: fullUrl.split(",")[1] || "",
            thumb: thumbUrl,
          });
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  },

  _renderPendingAttachmentsOnly() {
    const slot = this.shadowRoot.getElementById("ag-attach-strip");
    if (!slot) return;
    slot.innerHTML = this._pendingAttachmentsHtml();
  },

  _pendingAttachmentsHtml() {
    if (!this._agentPendingImgs.length && !this._agentPendingFiles.length) return "";
    const imgs = this._agentPendingImgs
      .map(
        (img, i) => `<div class="img-thumb"><img src="${img.thumb}" alt="upload"><button type="button" data-act="ag-img-rm" data-i="${i}" title="${this._t("Entfernen", "Remove")}">×</button></div>`
      )
      .join("");
    const files = this._agentPendingFiles
      .map(
        (f, i) => `<div class="file-chip">${icon("M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8zM14 2v6h6", 14)}<span class="fname" title="${esc(f.name)}">${esc(f.name)}</span><small>${esc(fmtBytes(f.size))}</small><button type="button" data-act="ag-file-rm" data-i="${i}" title="${this._t("Entfernen", "Remove")}">×</button></div>`
      )
      .join("");
    return `<div class="attach-strip">${imgs}${files}</div>`;
  },

  _renderMarkdown(raw) {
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
          const idx = this._codeBlocks.push(p.val) - 1;
          return `<div class="codeblk"><div class="codehead"><span>${esc(p.lang)}</span><button type="button" class="btn ghost sm" data-act="copy-code" data-idx="${idx}">${this._t("Kopieren", "Copy")}</button></div><pre><code>${esc(p.val)}</code></pre></div>`;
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
  },

  async _copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (_e) {
      /* fallback below */
    }
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      return true;
    } catch (_e) {
      return false;
    }
  },

  // ── Rename & Storage Limit Modals ──────────────────────────────────────

  _openRenameModal(chatId) {
    const summary = this._agentChats.find((c) => c.id === chatId);
    const currentTitle =
      (this._agentChat?.id === chatId ? this._agentChat.title : summary?.title) || "";
    this._renameChatId = chatId;
    const box = this.shadowRoot.getElementById("modal-slot");
    box.innerHTML = `
      <div class="overlay">
        <div class="modal">
          <h3>${this._t("Chat umbenennen", "Rename chat")}</h3>
          <input id="rename-input" type="text" maxlength="80" value="${esc(currentTitle)}" placeholder="${this._t("Neuer Chat-Titel…", "New chat title…")}">
          <div class="row" style="justify-content:flex-end;">
            <button type="button" class="btn ghost sm" data-act="rename-cancel">${this._t("Abbrechen", "Cancel")}</button>
            <button type="button" class="btn sm" data-act="rename-save">${this._t("Speichern", "Save")}</button>
          </div>
        </div>
      </div>`;
    requestAnimationFrame(() => {
      const inp = this.shadowRoot.getElementById("rename-input");
      if (inp) {
        inp.focus();
        inp.select();
      }
    });
  },

  _closeRenameModal() {
    this._renameChatId = null;
    const box = this.shadowRoot.getElementById("modal-slot");
    if (box) box.innerHTML = "";
  },

  async _submitRenameModal() {
    const chatId = this._renameChatId;
    const inp = this.shadowRoot.getElementById("rename-input");
    const newTitle = (inp?.value || "").trim();
    if (!chatId || !newTitle) {
      this._closeRenameModal();
      return;
    }
    this._closeRenameModal();
    try {
      const r = await this._ws("ai_plugin/agent/update", {
        chat_id: chatId,
        title: newTitle,
      });
      if (r?.chat) {
        this._upsertAgentSummary(r.chat);
        if (this._agentChat?.id === chatId) {
          this._agentChat.title = r.chat.title;
        }
        this._updateAgentHeaderTitle();
        this._renderAgentSidebarOnly();
        this._toast(this._t("Chat umbenannt.", "Chat renamed."));
      }
    } catch (err) {
      this._toast(err.message || String(err), true);
    }
  },

  async _openAgentSettingsModal() {
    try {
      this._agentSettings = await this._ws("ai_plugin/agent/settings/get");
    } catch (err) {
      this._toast(`Agent: ${err.message || err}`, true);
      return;
    }
    const s = this._agentSettings || { max_chats: 500, max_messages: 1000, chat_count: this._agentChats.length };
    const box = this.shadowRoot.getElementById("modal-slot");
    box.innerHTML = `
      <div class="overlay">
        <div class="modal">
          <h3>${this._t("Agent-Chat Speicherlimits", "Agent Chat Storage Limits")}</h3>
          <div class="small">
            ${this._t(
              `Aktuell gespeicherte Chats in SQLite: ${s.chat_count}. Älteste Chats bzw. älteste Nachrichten pro Chat werden automatisch bereinigt, sobald ein Limit überschritten wird.`,
              `Currently stored chats in SQLite: ${s.chat_count}. Oldest chats or oldest messages per chat are automatically pruned once a limit is exceeded.`
            )}
          </div>
          <div class="form-grid">
            <div class="fg">
              <label>${this._t("Max. Chats (10–50.000)", "Max chats (10–50,000)")}</label>
              <input id="ag-set-max-chats" type="number" min="10" max="50000" value="${esc(s.max_chats)}">
            </div>
            <div class="fg">
              <label>${this._t("Max. Nachrichten / Chat (20–50.000)", "Max messages / chat (20–50,000)")}</label>
              <input id="ag-set-max-messages" type="number" min="20" max="50000" value="${esc(s.max_messages)}">
            </div>
          </div>
          <div id="ag-set-warn"></div>
          <div class="row" style="justify-content:flex-end;">
            <button type="button" class="btn ghost sm" data-act="ag-settings-cancel">${this._t("Abbrechen", "Cancel")}</button>
            <button type="button" class="btn sm" data-act="ag-settings-save">${this._t("Speichern", "Save")}</button>
          </div>
        </div>
      </div>`;
    this._updateAgentSettingsWarning();
    requestAnimationFrame(() => this.shadowRoot.getElementById("ag-set-max-chats")?.focus());
  },

  _updateAgentSettingsWarning() {
    const warnEl = this.shadowRoot.getElementById("ag-set-warn");
    const inp = this.shadowRoot.getElementById("ag-set-max-chats");
    if (!warnEl || !inp) return;
    const val = parseInt(inp.value, 10);
    const count = this._agentSettings?.chat_count ?? this._agentChats.length;
    if (Number.isFinite(val) && val >= 10 && val < count) {
      const diff = count - val;
      warnEl.innerHTML = `<div class="notice amber">${this._t(
        `Achtung: Beim Speichern werden die ${diff} ältesten Chats dauerhaft gelöscht.`,
        `Warning: Saving will permanently delete the ${diff} oldest chats.`
      )}</div>`;
    } else {
      warnEl.innerHTML = "";
    }
  },

  _closeAgentSettingsModal() {
    const box = this.shadowRoot.getElementById("modal-slot");
    if (box) box.innerHTML = "";
  },

  async _submitAgentSettingsModal() {
    const maxChats = parseInt(this.shadowRoot.getElementById("ag-set-max-chats")?.value || "", 10);
    const maxMessages = parseInt(this.shadowRoot.getElementById("ag-set-max-messages")?.value || "", 10);
    this._closeAgentSettingsModal();
    try {
      const res = await this._ws("ai_plugin/agent/settings/save", {
        ...(Number.isFinite(maxChats) ? { max_chats: maxChats } : {}),
        ...(Number.isFinite(maxMessages) ? { max_messages: maxMessages } : {}),
      });
      this._agentSettings = res;
      const openId = this._agentChat?.id;
      await this._loadAgentList(false);
      if (openId) {
        if (this._agentChats.some((c) => c.id === openId)) {
          await this._selectAgentChat(openId);
        } else {
          this._agentChat = null;
          this._renderMain();
        }
      }
      this._toast(
        this._t(
          `Limits gespeichert (max. ${res.max_chats} Chats · ${res.max_messages} Nachrichten/Chat).`,
          `Limits saved (max ${res.max_chats} chats · ${res.max_messages} messages/chat).`
        )
      );
    } catch (err) {
      this._toast(err.message || String(err), true);
    }
  },

  // ── VIEW 0: AGENT / CHAT ───────────────────────────────────────────────

  _viewAgent() {
    const isDe = this._isDe();
    const chat = this._agentChat;
    const msgs = chat?.messages || [];
    const activeEntry = this._entries.find((e) => e.entry_id === this._entryId);
    const modelLabel = this._status?.model || activeEntry?.model || "";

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
          <div class="abubble">${this._renderMarkdown(m.text || "")}</div>
          <div class="ameta">
            ${m.seconds != null ? `<span>${esc(m.seconds)}s</span>` : ""}
            ${m.ephemeral ? `<span class="chip a">[Chat]</span>` : ""}
            ${tools}${sgs}
          </div>
        </div>`;
      })
      .join("");

    const streamHtml = this._agentStreaming
      ? `<div class="amsg assistant">
          <div class="abubble" id="ag-stream-body">${this._agentStreamText ? this._renderMarkdown(this._agentStreamText) : `<span class="small">${this._t("Denkt nach…", "Thinking…")}</span>`}<span class="acursor"></span></div>
        </div>`
      : "";

    return `
      <div class="agent-shell ${this._agentSideOpen ? "side-open" : ""}">
        <aside class="agent-side">
          <div class="agent-side-head">
            <button type="button" class="btn" style="width:100%;" data-act="ag-new">+ ${this._t("Neuer Chat", "New Chat")}</button>
          </div>
          <div class="agent-chat-list" id="ag-chat-list">${this._agentChatListHtml()}</div>
        </aside>

        <section class="agent-main">
          <div class="agent-top">
            <button type="button" class="btn ghost sm agent-side-toggle" data-act="ag-side">${icon("M3 6h18M3 12h18M3 18h18", 15)}</button>
            <div class="agent-title-wrap">
              <div class="agent-title" id="ag-title">${esc(chat?.title || this._t("Neuer Chat", "New Chat"))}</div>
              ${chat?.id ? `<button type="button" class="x edit" data-act="ag-rename" data-id="${esc(chat.id)}" title="${this._t("Chat umbenennen", "Rename chat")}">✎</button>` : ""}
            </div>
            ${modelLabel ? `<span class="chip x">${esc(modelLabel)}</span>` : ""}
            <label class="mem-pill ${this._agentMemory ? "" : "off"}" title="${this._t(
              "An: Gespräch wird normal ins Tagebuch archiviert. Aus: sendet [Chat]-Präfix (flüchtig für AI Core).",
              "On: archived normally to diary. Off: prepends [Chat] prefix (ephemeral for AI Core)."
            )}">
              <span>${this._agentMemory ? this._t("Gedächtnis", "Memory") : "[Chat]"}</span>
              <span class="switch"><input type="checkbox" id="ag-mem-toggle" ${this._agentMemory ? "checked" : ""}><i></i></span>
            </label>
            <button type="button" class="btn ghost sm" data-act="ag-settings" title="${this._t("Chat-Speicher & Limits", "Chat storage & limits")}">${icon("M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z", 14)}</button>
          </div>

          <div class="agent-msgs" id="ag-msgs">
            ${msgs.length || this._agentStreaming
              ? `${msgHtml}${streamHtml}`
              : `<div class="agent-empty">
                  <h3>${esc(activeEntry?.title || "Agent")}</h3>
                  <div>${this._t(
                    "Mehrzeiliger Chat direkt über dein AI Plugin — inkl. Smart-Home-Tools, Bildanalyse, Skript-Upload und Code-Formatierung.",
                    "Multiline chat powered directly by your AI Plugin — with smart-home tools, vision, script uploads, and code formatting."
                  )}</div>
                  <div class="small">${this._t(
                    "Tipp: Bilder oder Skripte (.yaml, .py, .sh, .json, .txt) per Button, Drag & Drop oder Strg+V anhängen.",
                    "Tip: attach images or scripts (.yaml, .py, .sh, .json, .txt) via button, drag & drop, or Ctrl+V."
                  )}</div>
                </div>`}
          </div>

          <div class="agent-comp">
            <div id="ag-attach-strip">${this._pendingAttachmentsHtml()}</div>
            <textarea id="ag-input" rows="2" placeholder="${this._t("Nachricht schreiben… (Enter sendet · Shift+Enter neue Zeile)", "Write a message… (Enter to send · Shift+Enter for newline)")}">${esc(this._agentDraft)}</textarea>
            <input type="file" id="ag-file" accept="image/*,.yaml,.yml,.py,.js,.mjs,.ts,.tsx,.jsx,.json,.sh,.bash,.zsh,.ps1,.txt,.md,.log,.csv,.xml,.toml,.ini,.cfg,.conf,.sql,.html,.css" multiple style="display:none;">
            <div class="agent-bar">
              <button type="button" class="btn ghost sm" data-act="ag-img-pick" ${this._agentStreaming ? "disabled" : ""}>${icon("M21.44 11.05l-9.19 9.19a6 6 0 01-8.49-8.49l9.19-9.19a4 4 0 015.66 5.66l-9.2 9.19a2 2 0 01-2.83-2.83l8.49-8.48", 14)}${this._t("Datei / Bild", "File / Image")}</button>
              <span class="agent-hint">${this._t("Strg+V oder Drag & Drop", "Ctrl+V or drag & drop")}</span>
              <div class="hspace"></div>
              ${this._agentStreaming
                ? `<button type="button" class="btn danger sm" data-act="ag-stop">${this._t("Stopp", "Stop")}</button>`
                : `<button type="button" class="btn sm" data-act="ag-send">${this._t("Senden", "Send")}</button>`}
            </div>
          </div>
        </section>
      </div>`;
  },

  _agentChatListHtml() {
    const isDe = this._isDe();
    if (!this._agentChats.length) {
      return `<div class="empty">${this._t("Noch keine Chats", "No chats yet")}</div>`;
    }
    return this._agentChats
      .map(
        (c) => `<div class="achat-row ${this._agentChat?.id === c.id ? "on" : ""}" data-act="ag-select" data-id="${esc(c.id)}">
          <div class="achat-info">
            <div class="achat-title">${esc(c.title)}</div>
            <div class="achat-sub">
              <span>${esc(ago(c.updated_at, isDe))}</span>
              ${c.memory === false ? `<span style="color:var(--amber);">[Chat]</span>` : ""}
            </div>
          </div>
          <button type="button" class="x edit achat-act" data-act="ag-rename" data-id="${esc(c.id)}" title="${this._t("Umbenennen", "Rename")}">✎</button>
          <button type="button" class="x achat-act" data-act="ag-del" data-id="${esc(c.id)}" title="${this._t("Löschen", "Delete")}">×</button>
        </div>`
      )
      .join("");
  },
};