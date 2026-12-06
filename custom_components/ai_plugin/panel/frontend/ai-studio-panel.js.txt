/*
 * AI Studio — Home Assistant Sidebar Panel (<ai-studio-panel>)
 * Modular ES-Module Orchestrator
 */

import { TABS, esc, icon } from "./modules/utils.js";
import { STYLE } from "./modules/styles.js";
import { value, setEdit, scanModels, saveAll } from "./modules/forms.js";
import {
  viewStudio,
  viewModel,
  viewDialog,
  viewVoice,
  viewMemory,
  viewTools,
  addPreset,
  mcpDirty,
} from "./modules/tabs.js";
import {
  loadCoreStatus,
  loadCoreDetails,
  loadCoreMemory,
  promptChipsHtml,
  renderCoreLogsOnly,
  handleCoreAction,
} from "./modules/aicore.js";
import {
  viewAgent,
  stopAgentStream,
  scrollAgentBottom,
  handleUploadFiles,
  handleAgentKeyDown,
  handleAgentInput,
  handleAgentAction,
} from "./modules/agent.js";

class AIStudioPanel extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });

    // Core HA & Entry State
    this._hass = null;
    this._entries = [];
    this._entryId = null;
    this._tab = "studio";
    this._theme = localStorage.getItem("ai_studio_theme") || "studio";
    this._busy = false;

    // Plugin Telemetry & Settings State
    this._status = null;
    this._settings = null;
    this._edits = {};
    this._errors = {};
    this._models = null;
    this._modelsError = null;
    this._modelOpen = false;

    // Voice & Plugin Memory State
    this._voice = null;
    this._enrollFor = null;
    this._memory = null;
    this._factEdit = null;
    this._diaryEdit = null;

    // MCP State
    this._mcp = null;
    this._mcpEdit = null;
    this._mcpErrors = null;
    this._presetPick = null;

    // AI Core Bridge State
    this._coreStatus = null;
    this._coreSub = "config";
    this._coreConfig = null;
    this._coreModels = [];
    this._coreSecrets = {};
    this._coreLogs = [];
    this._coreTestResult = null;
    this._coreRestartFields = [];
    this._rotatedKey = null;
    this._coreManifest = null;
    this._logLevel = "ALL";
    this._logFilter = "";

    // Unified Memory Subtab State
    this._memSub = "core_buffer";
    this._coreMemSearch = "";
    this._coreBufFilter = "all";
    this._coreMemData = null;
    this._coreMemError = null;
    this._coreMemReqId = 0;
    this._memSearchTimer = null;

    // Agent Chat Workspace State
    this._agentMode = false;
    this._agentLoaded = false;
    this._agentChats = [];
    this._agentChat = null;
    this._agentMemory = true;
    this._agentDraft = "";
    this._agentPendingImgs = [];
    this._agentPendingFiles = [];
    this._agentStreaming = false;
    this._agentStreamText = "";
    this._agentUnsub = null;
    this._agentSideOpen = false;
    this._agentSettings = null;
    this._renameChatId = null;
    this._codeBlocks = [];

    // Timers & Modals
    this._pollTimer = null;
    this._toastTimer = null;
    this._confirmResolve = null;

    this._initDom();
  }

  // ── Home Assistant Properties & Lifecycle ──────────────────────────────

  set hass(hass) {
    const first = !this._hass;
    this._hass = hass;
    if (first) {
      this._applyTheme(this._theme, true);
      this._render();
      this._loadAll();
    }
  }

  set narrow(val) {
    this.toggleAttribute("narrow", Boolean(val));
  }

  connectedCallback() {
    this._pollTimer = setInterval(() => this._poll(), 5000);
  }

  disconnectedCallback() {
    if (this._pollTimer) {
      clearInterval(this._pollTimer);
      this._pollTimer = null;
    }
    stopAgentStream(this);
  }

  // ── Localization, Theme & Status Helpers ───────────────────────────────

  _isDe() {
    return String(this._hass?.language || "de").toLowerCase().startsWith("de");
  }

  _t(de, en) {
    return this._isDe() ? de : en;
  }

  _applyTheme(theme, skipSave = false) {
    const mode = theme === "home_assistant" ? "home_assistant" : "studio";
    this._theme = mode;
    localStorage.setItem("ai_studio_theme", mode);
    if (mode === "home_assistant") this.setAttribute("theme", "home_assistant");
    else this.removeAttribute("theme");
    const btn = this.shadowRoot?.getElementById("hdr-theme-btn");
    if (btn) {
      btn.textContent = mode === "home_assistant" ? "HA Theme" : "Studio Glass";
    }
    if (!skipSave && this._settings?.system_fallback) {
      setEdit(this, "system_fallback", "panel_theme", mode);
    }
  }

  _coreEnabled() {
    const v = value(this, "ai_core", "ai_core_enabled");
    if (v !== undefined) return Boolean(v);
    return Boolean(this._coreStatus?.enabled);
  }

  _health() {
    const s = this._status;
    if (!s || s.error) return ["bad", this._t("Offline", "Offline")];
    const h = s.health || {};
    if (!h.reachable) return ["bad", this._t("Server offline", "Server unreachable")];
    if (h.model_listed === false) return ["warn", this._t("Modell fehlt", "Model missing")];
    if (h.ollama && !h.ollama.loaded) return ["cyan", this._t("Bereit (kalt)", "Ready (cold)")];
    return ["ok", this._t("Verbunden", "Connected")];
  }

  _mcpDirty() {
    return mcpDirty(this);
  }

  _dirty() {
    return Object.keys(this._edits).length > 0 || this._mcpDirty();
  }

  _tabDirty(tabId) {
    const map = {
      aicore: ["ai_core"],
      model: ["provider", "llm_settings"],
      dialog: ["vision_audio", "system_fallback"],
      voice: ["voice"],
      memory: ["memory"],
      tools: ["tools", "web_search", "admin_mcp"],
    };
    if (tabId === "tools" && this._mcpDirty()) return true;
    return (map[tabId] || []).some((sid) => this._edits[sid] && Object.keys(this._edits[sid]).length > 0);
  }

  // ── WebSocket Helper ───────────────────────────────────────────────────

  async _ws(type, data = {}) {
    if (!this._hass) throw new Error("Home Assistant connection not ready");
    const payload = { type, ...data };
    if (this._entryId && !("entry_id" in payload)) {
      payload.entry_id = this._entryId;
    }
    return this._hass.callWS(payload);
  }

  // ── Data Loading & Background Polling ──────────────────────────────────

  async _loadAll() {
    if (!this._hass) return;
    try {
      const ent = await this._hass.callWS({ type: "ai_plugin/entries" });
      this._entries = ent.entries || [];
      if (!this._entryId || !this._entries.some((e) => e.entry_id === this._entryId)) {
        const loaded = this._entries.find((e) => e.loaded) || this._entries[0];
        this._entryId = loaded ? loaded.entry_id : null;
      }
    } catch (_e) {
      /* single-entry fallback */
    }

    await Promise.all([
      this._loadStatus(),
      this._loadSettings(),
      loadCoreStatus(this),
    ]);

    if (!this._coreEnabled() && this._memSub !== "plugin") {
      this._memSub = "plugin";
    }

    this._render();
    await this._loadTabData();
  }

  async _loadStatus(recheck = false) {
    try {
      this._status = await this._ws("ai_plugin/status", recheck ? { recheck: true } : {});
    } catch (e) {
      this._status = { error: e.message || String(e) };
    }
  }

  async _loadSettings() {
    try {
      const r = await this._ws("ai_plugin/settings", { language: this._hass.language });
      this._settings = r.sections || {};
      const savedTheme = this._settings.system_fallback?.values?.panel_theme;
      if (savedTheme && !this._edits.system_fallback?.panel_theme) {
        this._applyTheme(savedTheme, true);
      }
    } catch (e) {
      this._toast(e.message || String(e), true);
    }
  }

  async _loadMemory() {
    try {
      this._memory = await this._ws("ai_plugin/memory");
    } catch (e) {
      this._toast(e.message || String(e), true);
    }
  }

  async _loadTabData() {
    if (this._agentMode) return;
    if (this._tab === "aicore") {
      await loadCoreDetails(this);
    } else if (this._tab === "voice") {
      try {
        this._voice = await this._ws("ai_plugin/voice");
      } catch (e) {
        this._voice = { enabled: false, error: e.message || String(e), people: [], satellites: [] };
      }
      this._renderMain();
    } else if (this._tab === "memory") {
      if (this._memSub === "plugin") {
        await this._loadMemory();
        this._renderMain();
      } else {
        await loadCoreMemory(this);
      }
    } else if (this._tab === "tools") {
      try {
        this._mcp = await this._ws("ai_plugin/mcp");
        if (!this._mcpEdit) {
          this._mcpEdit = JSON.parse(JSON.stringify(this._mcp.servers || []));
        }
      } catch (e) {
        this._toast(e.message || String(e), true);
      }
      this._renderMain();
    }
  }

  async _poll() {
    if (!this._hass || document.hidden || this._busy) return;
    if (this._agentMode) return;

    if (this._tab === "studio") {
      await Promise.all([this._loadStatus(), loadCoreStatus(this)]);
      this._renderHeaderStatus();
      // Nur neu zeichnen, wenn gerade kein Input im Studio aktiv fokussiert ist
      if (!this.shadowRoot.activeElement || this.shadowRoot.activeElement === document.body) {
        this._renderMain();
      }
    } else if (this._tab === "aicore" && this._coreSub === "logs" && this._coreStatus?.online) {
      try {
        const r = await this._ws("ai_plugin/core/logs", { limit: 180 });
        this._coreLogs = r.entries || [];
        renderCoreLogsOnly(this);
      } catch (_e) {
        /* ignore transient poll error */
      }
    }
  }

  // ── UI Feedback: Toast & Confirm Modal ─────────────────────────────────

  _toast(msg, isBad = false) {
    const slot = this.shadowRoot.getElementById("toast-slot");
    if (!slot) return;
    slot.innerHTML = `<div class="toast ${isBad ? "bad" : ""}">${esc(msg)}</div>`;
    if (this._toastTimer) clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      if (slot) slot.innerHTML = "";
    }, 4200);
  }

  _confirm(title, body, okLabel = "OK", isDanger = false) {
    return new Promise((resolve) => {
      this._confirmResolve = resolve;
      const slot = this.shadowRoot.getElementById("modal-slot");
      slot.innerHTML = `
        <div class="overlay">
          <div class="modal">
            <h3>${esc(title)}</h3>
            <div class="small" style="font-size:13px; line-height:1.5;">${esc(body)}</div>
            <div class="row" style="justify-content:flex-end;">
              <button type="button" class="btn ghost sm" data-act="confirm-cancel">${this._t("Abbrechen", "Cancel")}</button>
              <button type="button" class="btn ${isDanger ? "danger" : ""} sm" data-act="confirm-ok">${esc(okLabel)}</button>
            </div>
          </div>
        </div>`;
    });
  }

  // ── DOM Scaffolding & Rendering ────────────────────────────────────────

  _initDom() {
    this.shadowRoot.innerHTML = `
      <style>${STYLE}</style>
      <div class="page-wrap">
        <header>
          <button type="button" class="menu" data-act="menu" aria-label="Menu">${icon("M3 6h18M3 12h18M3 18h18", 20)}</button>
          <div class="brand-mark">AI</div>
          <div class="brand">
            <h1>AI Studio</h1>
            <small id="hdr-sub">Home Assistant · AI Plugin &amp; AI Core</small>
          </div>
          <div class="hspace"></div>
          <div class="row wrap" id="hdr-status"></div>
          <button type="button" class="pill theme-btn" id="hdr-theme-btn" data-act="toggle-theme" title="Theme wechseln">Studio Glass</button>
          <button type="button" class="pill agent-btn" id="hdr-agent-btn" data-act="toggle-agent">Agent Chat</button>
        </header>
        <nav id="main-nav"></nav>
        <main id="main-body"></main>
      </div>
      <div id="save-slot"></div>
      <div id="toast-slot"></div>
      <div id="modal-slot"></div>
    `;
    this._bindEvents();
  }

  _render() {
    this._renderHeaderStatus();
    this._renderAgentButton();
    this._renderNav();
    this._renderMain();
    this._renderSaveBar();
  }

  _renderHeaderStatus() {
    const sub = this.shadowRoot.getElementById("hdr-sub");
    if (sub && this._status?.model) {
      sub.textContent = `${this._status.model}${this._status.server ? ` · ${this._status.server}` : ""}`;
    }

    const slot = this.shadowRoot.getElementById("hdr-status");
    if (!slot) return;

    const [cls, text] = this._health();
    const cs = this._coreStatus;
    let corePill = "";
    if (this._coreEnabled()) {
      const cCls = cs?.online ? "ok" : "warn";
      const cTxt = cs?.online ? "AI Core" : "Core offline";
      corePill = `<span class="pill"><span class="dot ${cCls}"></span>${esc(cTxt)}</span>`;
    }

    const entrySelect =
      this._entries.length > 1
        ? `<select class="entry" data-act="entrypick">${this._entries
            .map((e) => `<option value="${esc(e.entry_id)}" ${e.entry_id === this._entryId ? "selected" : ""}>${esc(e.title)}</option>`)
            .join("")}</select>`
        : "";

    slot.innerHTML = `
      <span class="pill"><span class="dot ${cls}"></span>${esc(text)}</span>
      ${corePill}
      ${entrySelect}
    `;
  }

  _renderAgentButton() {
    const btn = this.shadowRoot.getElementById("hdr-agent-btn");
    if (!btn) return;
    btn.classList.toggle("on", this._agentMode);
    btn.innerHTML = this._agentMode
      ? `${icon("M19 12H5M12 19l-7-7 7-7", 14)} ${this._t("Zurück zum Studio", "Back to Studio")}`
      : `${icon("M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z", 14)} Agent Chat`;
  }

  _renderNav() {
    const nav = this.shadowRoot.getElementById("main-nav");
    if (!nav) return;
    nav.innerHTML = TABS.map(
      (t) => `<button type="button" data-tab="${t.id}" class="${this._tab === t.id ? "on" : ""}">
        ${icon(t.icon, 16)}
        <span>${esc(t.label)}</span>
        ${this._tabDirty(t.id) ? `<span class="badge"></span>` : ""}
      </button>`
    ).join("");
  }

  _renderMain() {
    const main = this.shadowRoot.getElementById("main-body");
    if (!main) return;
    this._codeBlocks = [];

    if (this._agentMode) {
      main.innerHTML = viewAgent(this);
      return;
    }

    if (this._tab === "studio") main.innerHTML = viewStudio(this);
    else if (this._tab === "aicore") main.innerHTML = viewAICore(this);
    else if (this._tab === "model") main.innerHTML = viewModel(this);
    else if (this._tab === "dialog") main.innerHTML = viewDialog(this);
    else if (this._tab === "voice") main.innerHTML = viewVoice(this);
    else if (this._tab === "memory") main.innerHTML = viewMemory(this);
    else if (this._tab === "tools") main.innerHTML = viewTools(this);
  }

  _renderSaveBar() {
    const slot = this.shadowRoot.getElementById("save-slot");
    if (!slot) return;
    if (!this._dirty() || this._agentMode) {
      slot.innerHTML = "";
      return;
    }
    slot.innerHTML = `
      <div class="savebar">
        <span>● ${this._t("Ungespeicherte Änderungen", "Unsaved changes")}</span>
        <button type="button" class="btn ghost sm" data-act="discard" ${this._busy ? "disabled" : ""}>${this._t("Verwerfen", "Discard")}</button>
        <button type="button" class="btn sm" data-act="save" ${this._busy ? "disabled" : ""}>${this._busy ? this._t("Speichere…", "Saving…") : this._t("Speichern & Anwenden", "Save & Apply")}</button>
      </div>`;
  }

  // ── Event Delegation ───────────────────────────────────────────────────

  _bindEvents() {
    const root = this.shadowRoot;

    // Click Events
    root.addEventListener("click", async (e) => {
      const tabBtn = e.target.closest("[data-tab]");
      if (tabBtn) {
        this._tab = tabBtn.dataset.tab;
        this._renderNav();
        this._renderMain();
        await this._loadTabData();
        return;
      }

      const coreSubBtn = e.target.closest("[data-coresub]");
      if (coreSubBtn) {
        this._coreSub = coreSubBtn.dataset.coresub;
        this._renderMain();
        await loadCoreDetails(this);
        return;
      }

      const memSubBtn = e.target.closest("[data-memsub]");
      if (memSubBtn) {
        this._memSub = memSubBtn.dataset.memsub;
        this._coreMemData = null;
        this._coreMemError = null;
        this._renderMain();
        if (this._memSub === "plugin") {
          await this._loadMemory();
          this._renderMain();
        } else {
          await loadCoreMemory(this);
        }
        return;
      }

      const actEl = e.target.closest("[data-act]");
      if (!actEl) return;
      const act = actEl.dataset.act;

      // Delegate to Agent & AI Core handlers first
      if (await handleAgentAction(this, act, actEl, e)) return;
      if (await handleCoreAction(this, act, actEl)) return;

      // Confirm Modal
      if (act === "confirm-ok" || act === "confirm-cancel") {
        const slot = this.shadowRoot.getElementById("modal-slot");
        if (slot) slot.innerHTML = "";
        if (this._confirmResolve) {
          this._confirmResolve(act === "confirm-ok");
          this._confirmResolve = null;
        }
        return;
      }

      // Header & Global Controls
      if (act === "menu") {
        this.dispatchEvent(new CustomEvent("hass-toggle-menu", { bubbles: true, composed: true }));
        return;
      }

      if (act === "toggle-theme") {
        this._applyTheme(this._theme === "home_assistant" ? "studio" : "home_assistant");
        return;
      }

      if (act === "recheck") {
        this._toast(this._t("Prüfe Verbindungen…", "Checking connections…"));
        await Promise.all([this._loadStatus(true), loadCoreStatus(this)]);
        this._renderHeaderStatus();
        this._renderMain();
        return;
      }

      if (act === "reload") {
        this._toast(this._t("Lade AI Plugin neu…", "Reloading AI Plugin…"));
        try {
          await this._ws("ai_plugin/reload");
        } catch (_e) {
          /* reload may briefly drop ws */
        }
        setTimeout(() => this._loadAll(), 1500);
        return;
      }

      if (act === "save") {
        await saveAll(this);
        return;
      }

      if (act === "discard") {
        this._edits = {};
        this._errors = {};
        this._mcpEdit = this._mcp ? JSON.parse(JSON.stringify(this._mcp.servers || [])) : null;
        this._mcpErrors = null;
        this._render();
        return;
      }

      // Generic Form Helpers
      if (act === "clearsecret") {
        setEdit(this, actEl.dataset.s, actEl.dataset.f, "");
        this._renderMain();
        return;
      }

      if (act === "modellist") {
        this._modelOpen = !this._modelOpen;
        this._renderMain();
        if (this._modelOpen && !this._models) {
          await scanModels(this);
        }
        return;
      }

      if (act === "scan") {
        this._models = null;
        this._modelsError = null;
        this._renderMain();
        await scanModels(this);
        return;
      }

      if (act === "pickmodel") {
        setEdit(this, "provider", "model", actEl.dataset.m);
        this._modelOpen = false;
        this._renderMain();
        return;
      }

      if (act === "devtoggle") {
        const sid = actEl.dataset.s;
        const fname = actEl.dataset.f;
        const devId = actEl.dataset.id;
        const cur = new Set(Array.isArray(value(this, sid, fname)) ? value(this, sid, fname) : []);
        if (cur.has(devId)) cur.delete(devId);
        else cur.add(devId);
        setEdit(this, sid, fname, [...cur]);
        this._renderMain();
        return;
      }

      // Voice Enrollment
      if (act === "enroll") {
        this._enrollFor = actEl.dataset.p;
        this._renderMain();
        return;
      }

      if (act === "enrollcancel") {
        this._enrollFor = null;
        this._renderMain();
        return;
      }

      if (act === "enrollgo") {
        const satSel = this.shadowRoot.querySelector('select[data-act="enrollsat"]');
        const device_id = satSel?.value;
        if (!device_id) return;
        try {
          await this._ws("ai_plugin/voice/enroll", { person_id: actEl.dataset.p, device_id });
          this._enrollFor = null;
          this._toast(this._t("Einlernen auf dem Satelliten gestartet!", "Enrollment started on satellite!"));
          this._renderMain();
        } catch (err) {
          this._toast(err.message || String(err), true);
        }
        return;
      }

      if (act === "voicedel") {
        const ok = await this._confirm(
          this._t("Stimmprofil löschen?", "Delete voice profile?"),
          this._t(`Alle Sprachsamples von ${actEl.dataset.n} löschen?`, `Delete all voice samples for ${actEl.dataset.n}?`),
          this._t("Löschen", "Delete"),
          true
        );
        if (!ok) return;
        try {
          await this._ws("ai_plugin/voice/delete", { person_id: actEl.dataset.p });
          this._voice = await this._ws("ai_plugin/voice");
          this._toast(this._t("Stimmprofil gelöscht.", "Voice profile deleted."));
          this._renderMain();
        } catch (err) {
          this._toast(err.message || String(err), true);
        }
        return;
      }

      // Plugin Memory CRUD (Facts, Diary, Scheduled Jobs)
      if (act === "factadd") {
        const owner = this.shadowRoot.getElementById("factowner")?.value;
        const fact = (this.shadowRoot.getElementById("factnew")?.value || "").trim();
        if (!owner || !fact) return;
        try {
          await this._ws("ai_plugin/memory/fact/add", { key: owner, fact });
          await this._loadMemory();
          this._renderMain();
        } catch (err) {
          this._toast(err.message || String(err), true);
        }
        return;
      }

      if (act === "factedit") {
        this._factEdit = { key: actEl.dataset.key, i: +actEl.dataset.i };
        this._renderMain();
        return;
      }

      if (act === "factcancel") {
        this._factEdit = null;
        this._renderMain();
        return;
      }

      if (act === "factsave") {
        const newFact = (this.shadowRoot.getElementById("factedit")?.value || "").trim();
        if (!newFact) return;
        try {
          await this._ws("ai_plugin/memory/fact/edit", {
            key: actEl.dataset.key,
            index: +actEl.dataset.i,
            old_fact: actEl.dataset.fact,
            new_fact: newFact,
          });
          this._factEdit = null;
          await this._loadMemory();
          this._renderMain();
        } catch (err) {
          this._toast(err.message || String(err), true);
        }
        return;
      }

      if (act === "forget") {
        try {
          await this._ws("ai_plugin/memory/fact/delete", {
            key: actEl.dataset.key,
            index: +actEl.dataset.i,
            fact: actEl.dataset.fact,
          });
          await this._loadMemory();
          this._renderMain();
        } catch (err) {
          this._toast(err.message || String(err), true);
        }
        return;
      }

      if (act === "diaryedit") {
        this._diaryEdit = actEl.dataset.id;
        this._renderMain();
        return;
      }

      if (act === "diarycancel") {
        this._diaryEdit = null;
        this._renderMain();
        return;
      }

      if (act === "diarysave") {
        const text = (this.shadowRoot.getElementById("diaryedit")?.value || "").trim();
        if (!text) return;
        try {
          await this._ws("ai_plugin/memory/diary/edit", { id: actEl.dataset.id, text });
          this._diaryEdit = null;
          await this._loadMemory();
          this._renderMain();
        } catch (err) {
          this._toast(err.message || String(err), true);
        }
        return;
      }

      if (act === "diarydel") {
        try {
          await this._ws("ai_plugin/memory/diary/delete", { id: actEl.dataset.id });
          await this._loadMemory();
          this._renderMain();
        } catch (err) {
          this._toast(err.message || String(err), true);
        }
        return;
      }

      if (act === "jobdel") {
        try {
          await this._ws("ai_plugin/memory/scheduled/delete", { id: actEl.dataset.id });
          await this._loadMemory();
          this._renderMain();
        } catch (err) {
          this._toast(err.message || String(err), true);
        }
        return;
      }

      // MCP Server Editor
      if (act === "mcpadd") {
        const transport = actEl.dataset.t;
        const srv =
          transport === "stdio"
            ? { index: this._mcpEdit.length, transport: "stdio", command: "", args: [], env: [], _dirty: true }
            : { index: this._mcpEdit.length, transport: "http", url: "", token: "", _dirty: true };
        this._mcpEdit.push(srv);
        this._mcpEdit._dirty = true;
        this._renderMain();
        this._renderSaveBar();
        this._renderNav();
        return;
      }

      if (act === "mcprm") {
        this._mcpEdit.splice(+actEl.dataset.pos, 1);
        this._mcpEdit._dirty = true;
        this._renderMain();
        this._renderSaveBar();
        this._renderNav();
        return;
      }

      if (act === "envadd") {
        const srv = this._mcpEdit[+actEl.dataset.pos];
        if (srv) {
          srv.env = srv.env || [];
          srv.env.push({ name: "", value: "" });
          srv._dirty = true;
          this._renderMain();
          this._renderSaveBar();
        }
        return;
      }

      if (act === "envrm") {
        const srv = this._mcpEdit[+actEl.dataset.pos];
        if (srv?.env) {
          srv.env.splice(+actEl.dataset.j, 1);
          srv._dirty = true;
          this._renderMain();
          this._renderSaveBar();
        }
        return;
      }

      if (act === "presetadd") {
        const val = (this.shadowRoot.getElementById("presetval")?.value || "").trim();
        if (this._presetPick) {
          await addPreset(this, this._presetPick, val);
          this._renderSaveBar();
        }
        return;
      }
    });

    // Input & Change Events
    const onFieldEvent = async (e, isChange) => {
      const t = e.target;
      if (handleAgentInput(this, t, isChange)) return;

      if (t.dataset.act === "entrypick" && isChange) {
        this._entryId = t.value;
        this._edits = {};
        this._errors = {};
        this._mcpEdit = null;
        await this._loadAll();
        return;
      }

      if (t.dataset.act === "presetpick" && isChange) {
        const key = t.value;
        if (!key) {
          this._presetPick = null;
          this._renderMain();
          return;
        }
        const preset = (this._mcp?.presets || []).find((p) => p.key === key);
        if (preset && !preset.needs_value) {
          await addPreset(this, key, "");
          this._renderSaveBar();
        } else {
          this._presetPick = key;
          this._renderMain();
        }
        return;
      }

      // Generic Settings Fields
      if (t.dataset.s && t.dataset.f) {
        const sid = t.dataset.s;
        const fname = t.dataset.f;
        const kind = t.dataset.k;
        let val;
        if (kind === "bool") {
          val = t.checked;
        } else if (kind === "num") {
          val = t.value === "" ? null : Number(t.value);
          // Sync paired range <-> number input without full re-render
          const pair = t.parentElement?.querySelectorAll(`input[data-s="${sid}"][data-f="${fname}"]`);
          pair?.forEach((el) => {
            if (el !== t) el.value = t.value;
          });
        } else {
          val = t.value;
        }
        setEdit(this, sid, fname, val);
        if (kind === "bool") {
          t.closest(".field")?.classList.toggle(
            "dirty",
            Boolean(this._edits[sid] && fname in this._edits[sid])
          );
        }
        return;
      }

      // MCP Server Fields
      if (t.dataset.mcp !== undefined) {
        const srv = this._mcpEdit?.[+t.dataset.mcp];
        if (!srv) return;
        srv._dirty = true;
        if (t.dataset.env !== undefined) {
          const env = srv.env[+t.dataset.env];
          if (env) env[t.dataset.ef] = t.value;
        } else if (t.dataset.mf === "args") {
          srv.args = t.value.split(/\s+/).filter(Boolean);
        } else if (t.dataset.mf) {
          srv[t.dataset.mf] = t.value;
        }
        this._renderSaveBar();
        this._renderNav();
        return;
      }

      // AI Core Specific Live Controls
      if (t.id === "cc-unlock-embed" && isChange) {
        const inp = this.shadowRoot.getElementById("cc-embed_model");
        if (inp) inp.disabled = !t.checked;
        return;
      }

      if (t.id === "cc-archiver_prompt") {
        const chips = this.shadowRoot.getElementById("cc-prompt-chips");
        if (chips) chips.innerHTML = promptChipsHtml(t.value);
        return;
      }

      if (t.id === "cc-log-level" || t.id === "cc-log-search") {
        if (t.id === "cc-log-level") this._logLevel = t.value;
        if (t.id === "cc-log-search") this._logFilter = t.value;
        renderCoreLogsOnly(this);
        return;
      }

      if (t.id === "cm-search" || t.id === "cm-buf-filter") {
        if (t.id === "cm-search") this._coreMemSearch = t.value;
        if (t.id === "cm-buf-filter") this._coreBufFilter = t.value;
        clearTimeout(this._memSearchTimer);
        this._memSearchTimer = setTimeout(() => loadCoreMemory(this, true), 260);
      }
    };

    root.addEventListener("input", (e) => onFieldEvent(e, false));
    root.addEventListener("change", (e) => onFieldEvent(e, true));

    // Keyboard Shortcuts
    root.addEventListener("keydown", (e) => {
      if (handleAgentKeyDown(this, e)) return;
      if (e.target.id === "factnew" && e.key === "Enter") {
        e.preventDefault();
        root.querySelector('[data-act="factadd"]')?.click();
      } else if (e.target.id === "cm-g-obj" && e.key === "Enter") {
        e.preventDefault();
        root.querySelector('[data-act="cm-g-add"]')?.click();
      }
    });

    // Clipboard Paste & Drag-and-Drop in Agent Chat
    root.addEventListener("paste", (e) => {
      if (!this._agentMode) return;
      const items = Array.from(e.clipboardData?.items || []);
      const files = items
        .filter((it) => it.kind === "file")
        .map((it) => it.getAsFile())
        .filter(Boolean);
      if (files.length) {
        e.preventDefault();
        handleUploadFiles(this, files);
      }
    });

    root.addEventListener("dragover", (e) => {
      const box = e.target.closest(".agent-main");
      if (!box) return;
      e.preventDefault();
      box.classList.add("drag-over");
    });

    root.addEventListener("dragleave", (e) => {
      const box = e.target.closest(".agent-main");
      if (box && !box.contains(e.relatedTarget)) {
        box.classList.remove("drag-over");
      }
    });

    root.addEventListener("drop", (e) => {
      const box = e.target.closest(".agent-main");
      if (!box) return;
      e.preventDefault();
      box.classList.remove("drag-over");
      if (e.dataTransfer?.files?.length) {
        handleUploadFiles(this, e.dataTransfer.files);
      }
    });
  }
}

if (!customElements.get("ai-studio-panel")) {
  customElements.define("ai-studio-panel", AIStudioPanel);
}