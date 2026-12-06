/*
 * AI Studio — Main Custom Element Panel (Modular Entrypoint)
 */

import { STYLE } from "./modules/styles.js";
import {
  THEME_KEY,
  AGENT_MODE_KEY,
  STRINGS,
  TABS,
  SUBTABS,
  esc,
  fmt,
  deepEq,
  strOf,
  arrOf
} from "./modules/utils.js";
import { handleAiCoreAction } from "./modules/aicore.js";
import {
  tabDashboard,
  tabModels,
  tabMemory,
  tabVoice,
  tabTools,
  tabSystem
} from "./modules/tabs.js";
import {
  initAgentState,
  loadAgentChats,
  selectAgentChat,
  createNewAgentChat,
  renameAgentChat,
  deleteAgentChat,
  toggleAgentMemory,
  handleAgentFiles,
  stopAgentMessage,
  sendAgentMessage,
  scrollAgentBottom,
  renderAgentWorkspace
} from "./modules/agent.js";

const NO_ENTRY_WS = new Set([
  "ai_plugin/agent/list",
  "ai_plugin/agent/get",
  "ai_plugin/agent/new",
  "ai_plugin/agent/rename",
  "ai_plugin/agent/delete",
  "ai_plugin/agent/stop",
  "ai_plugin/agent/set_memory",
  "ai_plugin/agent/settings/get",
  "ai_plugin/agent/settings/set"
]);

class AIStudioPanel extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._hass = null;
    this.narrow = false;
    this.entries = [];
    this.entryId = null;
    this.state = null;
    this.saved = {};
    this.draft = {};
    this.errors = {};
    this.revealed = {};
    this.tab = "dashboard";
    this.sub = {
      models: "llm",
      memory: "facts",
      voice: "pipeline",
      tools: "builtin",
      system: "actions"
    };
    this.busy = false;
    this.modelOpen = null;
    this.modelFilter = false;
    this.factFilter = "";
    this.graphFilter = "";
    this.newFactOwner = "User";
    this.logLevel = "ALL";
    this.logFilter = "";
    this.toastMsg = null;
    this.toastBad = false;
    this._toastTimer = null;
    this._confirmRes = null;
    this.confirmModal = null;

    this.theme = localStorage.getItem(THEME_KEY) || "glass";
    this.agentMode = localStorage.getItem(AGENT_MODE_KEY) === "1";
    initAgentState(this);
  }

  set hass(val) {
    const first = !this._hass && Boolean(val);
    this._hass = val;
    if (first) {
      this._bootstrap();
    }
  }

  get hass() {
    return this._hass;
  }

  set narrow(val) {
    this._narrow = Boolean(val);
    if (this._narrow) this.setAttribute("narrow", "");
    else this.removeAttribute("narrow");
  }

  get narrow() {
    return this._narrow;
  }

  get lang() {
    const l = this._hass?.language || navigator.language || "en";
    return l.toLowerCase().startsWith("de") ? "de" : "en";
  }

  t(key) {
    return STRINGS[this.lang]?.[key] || STRINGS.en[key] || key;
  }

  connectedCallback() {
    this._applyHostAttrs();
    this.render();
    if (this._hass && !this.state) {
      this._bootstrap();
    }
  }

  disconnectedCallback() {
    if (typeof this._agentUnsub === "function") {
      try {
        this._agentUnsub();
      } catch {
        // ignore
      }
      this._agentUnsub = null;
    }
  }

  _applyHostAttrs() {
    if (this.theme === "home_assistant") {
      this.setAttribute("theme", "home_assistant");
    } else {
      this.removeAttribute("theme");
    }
    if (this.agentMode) {
      this.setAttribute("agent-mode", "");
    } else {
      this.removeAttribute("agent-mode");
    }
  }

  async _ws(type, payload = {}) {
    if (!this._hass) throw new Error("Home Assistant connection not ready");
    const msg = { type, ...payload };
    if (this.entryId && !NO_ENTRY_WS.has(type) && msg.entry_id === undefined) {
      msg.entry_id = this.entryId;
    }
    return this._hass.callWS(msg);
  }

  async _bootstrap() {
    try {
      const res = await this._hass.callWS({ type: "ai_plugin/studio/entries" });
      this.entries = arrOf(res?.entries);
      if (!this.entryId && this.entries.length) {
        this.entryId = this.entries[0].entry_id;
      }
      if (this.entryId) {
        await this.loadState();
      } else {
        this.state = { empty: true };
        this.render();
      }
      if (this.agentMode) {
        await loadAgentChats(this);
      }
    } catch (err) {
      // Fallback: try direct state fetch without entries endpoint
      try {
        await this.loadState();
        if (this.agentMode) await loadAgentChats(this);
      } catch (e2) {
        this.state = { error: err?.message || e2?.message || String(err) };
        this.render();
      }
    }
  }

  async loadState(keepDraft = false) {
    const res = await this._ws("ai_plugin/studio/state", {});
    this.state = res || {};
    if (!this.entryId && res?.entry_id) {
      this.entryId = res.entry_id;
    }
    const opts = structuredClone(res?.options || res?.config || {});
    if (!Array.isArray(opts.mcp_servers)) opts.mcp_servers = [];
    this.saved = structuredClone(opts);
    if (!keepDraft) {
      this.draft = structuredClone(opts);
      this.errors = {};
    }
    this.render();
  }

  hasDirty() {
    return !deepEq(this.draft, this.saved);
  }

  toast(msg, bad = false) {
    this.toastMsg = msg;
    this.toastBad = Boolean(bad);
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      this.toastMsg = null;
      this.render();
    }, 3800);
    this.render();
  }

  confirm(title, message) {
    return new Promise((resolve) => {
      this._confirmRes = resolve;
      this.confirmModal = {
        title: title || this.t("confirmDefault"),
        message: message || this.t("confirmMsg")
      };
      this.render();
    });
  }

  _resolveConfirm(val) {
    const fn = this._confirmRes;
    this._confirmRes = null;
    this.confirmModal = null;
    this.render();
    if (fn) fn(Boolean(val));
  }

  toggleTheme() {
    this.theme = this.theme === "glass" ? "home_assistant" : "glass";
    localStorage.setItem(THEME_KEY, this.theme);
    this._applyHostAttrs();
    this.toast(
      this.theme === "home_assistant"
        ? this.t("themeSwitchedHa")
        : this.t("themeSwitchedGlass")
    );
  }

  async toggleAgentMode(force = null) {
    this.agentMode = force !== null ? Boolean(force) : !this.agentMode;
    localStorage.setItem(AGENT_MODE_KEY, this.agentMode ? "1" : "0");
    this._applyHostAttrs();
    this.render();
    if (this.agentMode) {
      await loadAgentChats(this);
      scrollAgentBottom(this);
    }
  }

  async saveOptions() {
    if (!this.hasDirty()) {
      this.toast(this.t("noChanges"));
      return;
    }
    this.busy = true;
    this.errors = {};
    this.render();
    try {
      const res = await this._ws("ai_plugin/studio/save", {
        options: this.draft
      });
      if (res?.errors && Object.keys(res.errors).length) {
        this.errors = res.errors;
        this.toast(this.t("saveFailed"), true);
      } else {
        this.saved = structuredClone(this.draft);
        this.toast(this.t("saved"));
        await this.loadState(false);
      }
    } catch (err) {
      this.toast(err?.message || this.t("saveFailed"), true);
    } finally {
      this.busy = false;
      this.render();
    }
  }

  discardOptions() {
    this.draft = structuredClone(this.saved);
    this.errors = {};
    this.render();
  }

  async _handleAction(act, el) {
    if (await handleAiCoreAction(this, act)) return;

    const de = this.lang === "de";

    if (act === "toggle-theme") {
      this.toggleTheme();
      return;
    }
    if (act === "toggle-agent") {
      await this.toggleAgentMode();
      return;
    }
    if (act === "save") {
      await this.saveOptions();
      return;
    }
    if (act === "discard") {
      this.discardOptions();
      return;
    }
    if (act === "reveal") {
      const k = el.dataset.k;
      this.revealed[k] = !this.revealed[k];
      this.render();
      return;
    }
    if (act === "combo") {
      const k = el.dataset.k;
      this.modelOpen = this.modelOpen === k ? null : k;
      this.modelFilter = false;
      this.render();
      return;
    }

    // Agent actions
    if (act === "agent-new") return createNewAgentChat(this);
    if (act === "agent-side") {
      this.agentSideOpen = !this.agentSideOpen;
      this.render();
      return;
    }
    if (act === "agent-attach") {
      this.shadowRoot?.getElementById("agent-file-input")?.click();
      return;
    }
    if (act === "agent-send") return sendAgentMessage(this);
    if (act === "agent-stop") return stopAgentMessage(this);

    // MCP mutations in draft
    if (act === "mcp-add") {
      const list = arrOf(this.draft.mcp_servers);
      this.draft.mcp_servers = [
        ...list,
        { command: "", args: [], env: {}, disabled: false }
      ];
      this.render();
      return;
    }
    if (act === "mcp-del") {
      const i = Number(el.dataset.i);
      this.draft.mcp_servers = arrOf(this.draft.mcp_servers).filter((_, idx) => idx !== i);
      this.render();
      return;
    }
    if (act === "env-add") {
      const i = Number(el.dataset.i);
      const list = structuredClone(arrOf(this.draft.mcp_servers));
      if (list[i]) {
        list[i].env ||= {};
        let k = "NEW_VAR";
        let n = 1;
        while (k in list[i].env) k = `NEW_VAR_${++n}`;
        list[i].env[k] = "";
        this.draft.mcp_servers = list;
        this.render();
      }
      return;
    }
    if (act === "env-del") {
      const i = Number(el.dataset.i);
      const ek = el.dataset.ek;
      const list = structuredClone(arrOf(this.draft.mcp_servers));
      if (list[i]?.env) {
        delete list[i].env[ek];
        this.draft.mcp_servers = list;
        this.render();
      }
      return;
    }

    // Backend WS actions
    this.busy = true;
    this.render();
    try {
      if (act === "rescan") {
        const res = await this._ws("ai_plugin/studio/models", {});
        if (this.state && res?.models) this.state.models = res.models;
        this.toast(
          de
            ? `${arrOf(res?.models).length} Modelle gefunden.`
            : `Found ${arrOf(res?.models).length} models.`
        );
      } else if (act === "reload") {
        await this._ws("ai_plugin/studio/reload", {});
        this.toast(this.t("reloaded"));
        await this.loadState(true);
      } else if (act === "reindex") {
        await this._ws("ai_plugin/studio/reindex", {});
        this.toast(de ? "Suchindex neu aufgebaut." : "Search index rebuilt.");
      } else if (act === "mcp-reload") {
        await this._ws("ai_plugin/studio/mcp_reload", {});
        this.toast(this.t("reloaded"));
        await this.loadState(true);
      } else if (act === "fact-add") {
        const ownerEl = this.shadowRoot?.getElementById("new-fact-owner");
        const textEl = this.shadowRoot?.getElementById("new-fact-text");
        const owner = strOf(ownerEl?.value, "User").trim() || "User";
        const fact = strOf(textEl?.value).trim();
        this.newFactOwner = owner;
        if (fact) {
          await this._ws("ai_plugin/studio/fact_add", { owner, fact });
          if (textEl) textEl.value = "";
          await this.loadState(true);
        }
      } else if (act === "fact-del") {
        await this._ws("ai_plugin/studio/fact_delete", { id: el.dataset.id });
        await this.loadState(true);
      } else if (act === "graph-add") {
        const sEl = this.shadowRoot?.getElementById("new-tr-s");
        const pEl = this.shadowRoot?.getElementById("new-tr-p");
        const oEl = this.shadowRoot?.getElementById("new-tr-o");
        const subject = strOf(sEl?.value).trim();
        const predicate = strOf(pEl?.value).trim();
        const object = strOf(oEl?.value).trim();
        if (subject && predicate && object) {
          await this._ws("ai_plugin/studio/graph_add", { subject, predicate, object });
          if (sEl) sEl.value = "";
          if (pEl) pEl.value = "";
          if (oEl) oEl.value = "";
          await this.loadState(true);
        }
      } else if (act === "graph-del") {
        await this._ws("ai_plugin/studio/graph_delete", { id: el.dataset.id });
        await this.loadState(true);
      } else if (act === "diary-run") {
        await this._ws("ai_plugin/studio/diary_run", {});
        this.toast(de ? "Tagebuch erstellt." : "Diary entry created.");
        await this.loadState(true);
      } else if (act === "diary-del") {
        await this._ws("ai_plugin/studio/diary_delete", { id: el.dataset.id });
        await this.loadState(true);
      } else if (act === "history-clear") {
        const ok = await this.confirm(
          de ? "Verlauf leeren" : "Clear History",
          de ? "Kurzzeit-Gesprächsverlauf wirklich löschen?" : "Clear short-term conversation buffer?"
        );
        if (ok) {
          await this._ws("ai_plugin/studio/history_clear", {});
          this.toast(this.t("cleared"));
          await this.loadState(true);
        }
      } else if (act === "speaker-del") {
        await this._ws("ai_plugin/studio/speaker_delete", { name: el.dataset.name });
        await this.loadState(true);
      } else if (act === "face-del") {
        await this._ws("ai_plugin/studio/face_delete", { name: el.dataset.name });
        await this.loadState(true);
      } else if (act === "logs-refresh") {
        await this.loadState(true);
      } else if (act === "logs-clear") {
        await this._ws("ai_plugin/studio/logs_clear", {});
        this.toast(this.t("cleared"));
        await this.loadState(true);
      } else if (act === "export") {
        const data = await this._ws("ai_plugin/studio/export", {});
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `ai-studio-backup-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(url);
        this.toast(this.t("exported"));
      } else if (act === "import-trigger") {
        this.shadowRoot?.getElementById("import-file")?.click();
      } else if (act === "reset-defaults") {
        const ok = await this.confirm(
          de ? "Werkseinstellungen" : "Reset Defaults",
          de ? "Alle Einstellungen auf Standard zurücksetzen?" : "Reset all options to defaults?"
        );
        if (ok) {
          await this._ws("ai_plugin/studio/reset", {});
          this.toast(this.t("saved"));
          await this.loadState(false);
        }
      }
    } catch (err) {
      this.toast(err?.message || String(err), true);
    } finally {
      this.busy = false;
      this.render();
    }
  }

  _bindEvents() {
    const root = this.shadowRoot;
    if (!root) return;

    root.addEventListener("click", (e) => {
      const target = e.target;
      if (!(target instanceof Element)) return;

      // Close open model dropdown on outside click
      if (this.modelOpen && !target.closest(".combo")) {
        this.modelOpen = null;
        this.render();
      }

      const copyBtn = target.closest("[data-copy]");
      if (copyBtn) {
        const code = decodeURIComponent(copyBtn.dataset.copy || "");
        navigator.clipboard?.writeText(code);
        this.toast(this.t("agentCopied"));
        return;
      }

      const pick = target.closest("[data-model-pick]");
      if (pick) {
        const k = pick.dataset.modelPick;
        this.draft[k] = pick.dataset.val;
        this.modelOpen = null;
        this.render();
        return;
      }

      const tabBtn = target.closest("[data-nav]");
      if (tabBtn) {
        this.tab = tabBtn.dataset.nav;
        this.render();
        return;
      }

      const subBtn = target.closest("[data-sub]");
      if (subBtn) {
        this.sub[subBtn.dataset.tab] = subBtn.dataset.sub;
        this.render();
        return;
      }

      const confirmBtn = target.closest("[data-confirm]");
      if (confirmBtn) {
        this._resolveConfirm(confirmBtn.dataset.confirm === "1");
        return;
      }

      // Agent chat sidebar & attachments
      const rmImg = target.closest("[data-agent-rm-img]");
      if (rmImg) {
        const idx = Number(rmImg.dataset.agentRmImg);
        this.agentImages = this.agentImages.filter((_, i) => i !== idx);
        this.render();
        return;
      }
      const rmFile = target.closest("[data-agent-rm-file]");
      if (rmFile) {
        const idx = Number(rmFile.dataset.agentRmFile);
        this.agentFiles = this.agentFiles.filter((_, i) => i !== idx);
        this.render();
        return;
      }
      const renBtn = target.closest("[data-agent-rename]");
      if (renBtn) {
        e.stopPropagation();
        renameAgentChat(this, renBtn.dataset.agentRename);
        return;
      }
      const delBtn = target.closest("[data-agent-del]");
      if (delBtn) {
        e.stopPropagation();
        deleteAgentChat(this, delBtn.dataset.agentDel);
        return;
      }
      const selRow = target.closest("[data-agent-select]");
      if (selRow) {
        selectAgentChat(this, selRow.dataset.agentSelect);
        return;
      }

      const actEl = target.closest("[data-act]");
      if (actEl) {
        this._handleAction(actEl.dataset.act, actEl);
      }
    });

    root.addEventListener("input", (e) => {
      const el = e.target;
      if (!(el instanceof HTMLElement)) return;

      if (el.id === "agent-input") {
        this.agentInput = el.value;
        el.style.height = "auto";
        el.style.height = `${Math.min(el.scrollHeight, 210)}px`;
        return;
      }

      if (el.dataset.ui) {
        this[el.dataset.ui] = el.value;
        this.render();
        const ref = root.querySelector(`[data-ui="${el.dataset.ui}"]`);
        if (ref) {
          ref.focus();
          if (typeof ref.setSelectionRange === "function") {
            const len = ref.value.length;
            ref.setSelectionRange(len, len);
          }
        }
        return;
      }

      if (el.dataset.mcp !== undefined) {
        const idx = Number(el.dataset.mcp);
        const f = el.dataset.f;
        const list = structuredClone(arrOf(this.draft.mcp_servers));
        if (list[idx]) {
          if (f === "args") {
            list[idx].args = el.value.trim() ? el.value.trim().split(/\s+/) : [];
          } else if (f !== "disabled") {
            list[idx][f] = el.value;
          }
          this.draft.mcp_servers = list;
          this._updateSaveBar();
        }
        return;
      }

      if (el.dataset.env !== undefined) {
        const idx = Number(el.dataset.env);
        const oldK = el.dataset.ek;
        const part = el.dataset.part;
        const list = structuredClone(arrOf(this.draft.mcp_servers));
        if (list[idx]?.env) {
          if (part === "v") {
            list[idx].env[oldK] = el.value;
          } else {
            const newK = el.value.trim();
            if (newK && newK !== oldK) {
              const val = list[idx].env[oldK];
              delete list[idx].env[oldK];
              list[idx].env[newK] = val;
              el.dataset.ek = newK;
            }
          }
          this.draft.mcp_servers = list;
          this._updateSaveBar();
        }
        return;
      }

      const k = el.dataset.k;
      if (!k) return;
      const spec = this.state?.schema?.[k];
      if (!spec) return;

      if (spec.type === "int" || spec.type === "float") {
        const num = fmt(spec.type, el.value);
        if (!Number.isNaN(num)) {
          this.draft[k] = num;
          root.querySelectorAll(`[data-k="${k}"]`).forEach((peer) => {
            if (peer !== el) peer.value = num;
          });
          this._updateSaveBar();
        }
      } else if (spec.type === "list") {
        this.draft[k] = el.value
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean);
        this._updateSaveBar();
      } else if (spec.type !== "bool") {
        this.draft[k] = el.value;
        if (el.dataset.combo) {
          this.modelOpen = k;
          this.modelFilter = true;
        }
        this._updateSaveBar();
      }
    });

    root.addEventListener("change", async (e) => {
      const el = e.target;
      if (!(el instanceof HTMLElement)) return;

      if (el.id === "entry-select") {
        this.entryId = el.value;
        await this.loadState(false);
        return;
      }

      if (el.id === "agent-mem-toggle") {
        await toggleAgentMemory(this, el.checked);
        return;
      }

      if (el.id === "agent-file-input" && el.files?.length) {
        await handleAgentFiles(this, el.files);
        el.value = "";
        return;
      }

      if (el.id === "import-file" && el.files?.[0]) {
        try {
          const raw = await el.files[0].text();
          const data = JSON.parse(raw);
          await this._ws("ai_plugin/studio/import", { data });
          this.toast(this.t("imported"));
          await this.loadState(false);
        } catch (err) {
          this.toast(err?.message || String(err), true);
        } finally {
          el.value = "";
        }
        return;
      }

      if (el.dataset.mcp !== undefined && el.dataset.f === "disabled") {
        const idx = Number(el.dataset.mcp);
        const list = structuredClone(arrOf(this.draft.mcp_servers));
        if (list[idx]) {
          list[idx].disabled = !el.checked;
          this.draft.mcp_servers = list;
          this.render();
        }
        return;
      }

      const k = el.dataset.k;
      if (!k) return;
      const spec = this.state?.schema?.[k];
      if (!spec) return;

      if (spec.type === "bool") {
        this.draft[k] = Boolean(el.checked);
        this.render();
      } else if (spec.type === "select") {
        this.draft[k] = el.value;
        this.render();
      }
    });

    root.addEventListener("keydown", (e) => {
      const el = e.target;
      if (el instanceof HTMLElement && el.id === "agent-input") {
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          sendAgentMessage(this);
        }
      }
    });

    root.addEventListener("paste", async (e) => {
      if (!this.agentMode) return;
      const items = Array.from(e.clipboardData?.files || []);
      if (items.length) {
        e.preventDefault();
        await handleAgentFiles(this, items);
      }
    });

    root.addEventListener("dragover", (e) => {
      if (!this.agentMode) return;
      e.preventDefault();
      if (!this.agentDragOver) {
        this.agentDragOver = true;
        root.getElementById("agent-dropzone")?.classList.add("drag-over");
      }
    });

    root.addEventListener("dragleave", (e) => {
      if (!this.agentMode) return;
      if (e.target === root.getElementById("agent-dropzone")) {
        this.agentDragOver = false;
        root.getElementById("agent-dropzone")?.classList.remove("drag-over");
      }
    });

    root.addEventListener("drop", async (e) => {
      if (!this.agentMode) return;
      e.preventDefault();
      this.agentDragOver = false;
      root.getElementById("agent-dropzone")?.classList.remove("drag-over");
      const files = Array.from(e.dataTransfer?.files || []);
      if (files.length) {
        await handleAgentFiles(this, files);
      }
    });
  }

  _updateSaveBar() {
    const existing = this.shadowRoot?.querySelector(".savebar");
    const dirty = this.hasDirty();
    if (dirty && !existing) {
      this.render();
    } else if (!dirty && existing) {
      existing.remove();
    }
  }

  _renderBody() {
    if (!this.state) {
      return `<div class="loading">${esc(this.t("loading"))}</div>`;
    }
    if (this.state.empty) {
      return `<div class="card">
        <h2>AI Studio</h2>
        <div class="big">${esc(this.t("noEntry"))}</div>
        <p class="sub">${esc(this.t("noEntryHint"))}</p>
      </div>`;
    }
    if (this.state.error) {
      return `<div class="card">
        <h2>AI Studio</h2>
        <div class="notice red">${esc(this.state.error)}</div>
      </div>`;
    }
    if (this.agentMode) {
      return renderAgentWorkspace(this);
    }

    let content = "";
    if (this.tab === "dashboard") content = tabDashboard(this);
    else if (this.tab === "models") content = tabModels(this);
    else if (this.tab === "memory") content = tabMemory(this);
    else if (this.tab === "voice") content = tabVoice(this);
    else if (this.tab === "tools") content = tabTools(this);
    else if (this.tab === "system") content = tabSystem(this);

    return `<main>${content}</main>`;
  }

  render() {
    if (!this.shadowRoot) return;
    if (!this._bound) {
      this._bound = true;
      this._bindEvents();
    }

    const online = Boolean(this.state?.status?.online || this.state?.status?.llm_online);
    const dirty = !this.agentMode && this.hasDirty();
    const themeLabel =
      this.theme === "home_assistant" ? this.t("themeBtnHa") : this.t("themeBtnGlass");

    this.shadowRoot.innerHTML = `
      <style>${STYLE}</style>
      <div class="page-wrap">
        <header>
          <button type="button" class="menu" aria-label="Menu" onclick="this.getRootNode().host.dispatchEvent(new CustomEvent('hass-toggle-menu',{bubbles:true,composed:true}))">☰</button>
          <div class="brand-mark">AI</div>
          <div class="brand">
            <h1>AI Studio</h1>
            <small>${esc(this.t("subtitle"))}</small>
          </div>
          <div class="hspace"></div>
          ${
            this.entries.length > 1
              ? `<select id="entry-select" class="entry">
                  ${this.entries
                    .map(
                      (en) =>
                        `<option value="${esc(en.entry_id)}" ${en.entry_id === this.entryId ? "selected" : ""}>${esc(en.title || en.entry_id)}</option>`
                    )
                    .join("")}
                </select>`
              : ""
          }
          <span class="pill"><i class="dot ${online ? "ok" : "warn"}"></i>${esc(this.t("live"))}</span>
          <button type="button" class="pill theme-btn" data-act="toggle-theme">${esc(themeLabel)}</button>
          <button type="button" class="pill agent-btn ${this.agentMode ? "on" : ""}" data-act="toggle-agent">
            ${esc(this.agentMode ? this.t("agentBtnBack") : this.t("agentBtn"))}
          </button>
        </header>

        ${
          !this.agentMode && this.state && !this.state.empty && !this.state.error
            ? `<nav>
                ${TABS.map(
                  (tb) =>
                    `<button type="button" class="${this.tab === tb.id ? "on" : ""}" data-nav="${tb.id}">
                      ${esc(tb.label[this.lang] || tb.label.en)}
                    </button>`
                ).join("")}
              </nav>`
            : ""
        }

        ${this._renderBody()}
      </div>

      ${
        dirty
          ? `<div class="savebar">
              <span>${esc(this.t("unsaved"))}</span>
              <button type="button" class="btn ghost sm" data-act="discard" ${this.busy ? "disabled" : ""}>${esc(this.t("discard"))}</button>
              <button type="button" class="btn mag sm" data-act="save" ${this.busy ? "disabled" : ""}>${esc(this.t("save"))}</button>
            </div>`
          : ""
      }

      ${
        this.toastMsg
          ? `<div class="toast ${this.toastBad ? "bad" : ""}">${esc(this.toastMsg)}</div>`
          : ""
      }

      ${
        this.confirmModal
          ? `<div class="overlay">
              <div class="modal">
                <h3>${esc(this.confirmModal.title)}</h3>
                <div class="small">${esc(this.confirmModal.message)}</div>
                <div class="row" style="justify-content:flex-end">
                  <button type="button" class="btn ghost" data-confirm="0">${esc(this.t("cancel"))}</button>
                  <button type="button" class="btn danger" data-confirm="1">${esc(this.t("apply"))}</button>
                </div>
              </div>
            </div>`
          : ""
      }
    `;
  }
}

if (!customElements.get("ai-studio-panel")) {
  customElements.define("ai-studio-panel", AIStudioPanel);
}