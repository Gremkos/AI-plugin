/*
 * AI Studio — Unified Control Center & Persistent Agent for AI Plugin & AI Core
 *
 * Modular ES Web Component for Home Assistant's sidebar.
 * Talks exclusively to admin-only `ai_plugin/*` websocket commands.
 * Secrets (including ADMIN_API_KEY) never leave Home Assistant.
 * Automatically adapts UI strings to German (de*) or English (default).
 */

import { TABS, esc, parseList, icon } from "./modules/utils.js";
import { STYLE } from "./modules/styles.js";
import { formMethods } from "./modules/forms.js";
import { tabMethods } from "./modules/tabs.js";
import { aicoreMethods } from "./modules/aicore.js";
import { agentMethods } from "./modules/agent.js";

class AIStudioPanel extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._tab = this._savedTab();
    this._theme = this._savedTheme();
    this._agentMode = false;
    this._coreSub = "config"; // config | prompt | security | logs | inspector
    this._memSub = "core_buffer"; // core_buffer | core_diary | core_graph | plugin

    this._entryId = null;
    this._entries = [];
    this._status = null;
    this._settings = null;
    this._edits = {};
    this._errors = {};

    this._voice = null;
    this._memory = null;
    this._mcp = null;
    this._mcpEdit = null;
    this._models = null;

    // AI Core state
    this._coreStatus = null;
    this._coreConfig = null;
    this._coreRestartFields = [];
    this._coreSecrets = null;
    this._coreLogs = [];
    this._corePrompts = [];
    this._corePromptIdx = 0;
    this._corePromptError = null;
    this._coreModels = [];
    this._coreEngine = null;
    this._coreEngineError = null;
    this._coreEngineRestartRequired = false;
    this._coreEngineBusy = false;
    this._coreEngineWasRestarting = false;
    this._coreManifest = null;
    this._coreTestResult = null;
    this._rotatedKey = null;

    // AI Core Memory state
    this._coreMemSearch = "";
    this._coreBufFilter = "all";
    this._coreMemData = null;
    this._coreMemError = null;
    this._coreMemReqId = 0;
    this._logFilter = "";
    this._logLevel = "ALL";

    // Agent / Chat state
    this._agentChats = [];
    this._agentChat = null; // full active chat {id, title, memory, entry_id, messages: []}
    this._agentMemory = true;
    this._agentDraft = "";
    this._agentPendingImgs = []; // [{data, mime_type, thumb}]
    this._agentPendingFiles = []; // [{name, content, size, ext}]
    this._agentStreaming = false;
    this._agentStreamText = "";
    this._agentUnsub = null;
    this._agentSideOpen = false;
    this._agentLoaded = false;
    this._codeBlocks = [];
    this._renameChatId = null;
    this._agentSettings = null;

    this._busy = false;
    this._started = false;
    this._confirmResolve = null;
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._started) {
      this._started = true;
      this._boot();
    }
  }
  get hass() {
    return this._hass;
  }
  set narrow(v) {
    this.toggleAttribute("narrow", !!v);
  }
  set panel(_v) {}
  set route(_v) {}

  connectedCallback() {
    this._timer = setInterval(() => this._tick(), 5000);
    this._vis = () => document.visibilityState === "visible" && this._tick();
    document.addEventListener("visibilitychange", this._vis);
  }

  disconnectedCallback() {
    clearInterval(this._timer);
    document.removeEventListener("visibilitychange", this._vis);
    this._stopAgentStream();
  }

  _isDe() {
    const lang = String(this._hass?.language || navigator.language || "en").toLowerCase();
    return lang.startsWith("de");
  }

  _t(de, en) {
    return this._isDe() ? de : en;
  }

  _savedTheme() {
    try {
      const t = localStorage.getItem("ai_studio_panel_theme");
      if (t === "ai_studio" || t === "home_assistant") return t;
    } catch (_e) {
      /* ignore */
    }
    return "ai_studio";
  }

  _hasLocalTheme() {
    try {
      const t = localStorage.getItem("ai_studio_panel_theme");
      return t === "ai_studio" || t === "home_assistant";
    } catch (_e) {
      return false;
    }
  }

  _applyTheme(theme, persist = true) {
    const resolved = theme === "home_assistant" ? "home_assistant" : "ai_studio";
    this._theme = resolved;
    this.setAttribute("theme", resolved);
    if (persist) {
      try {
        localStorage.setItem("ai_studio_panel_theme", resolved);
      } catch (_e) {
        /* ignore */
      }
    }
    this._renderThemeButton();
  }

  _renderThemeButton() {
    const btn = this.shadowRoot?.getElementById("htheme");
    if (!btn) return;
    if (this._theme === "home_assistant") {
      btn.innerHTML = `${icon("M3 10.5L12 3l9 7.5V21h-6v-6H9v6H3z", 13)}${this._t("HA-Design", "HA Theme")}`;
      btn.title = this._t("Auf AI Studio Glas-Design umschalten", "Switch to AI Studio glass theme");
    } else {
      btn.innerHTML = `${icon("M12 2l2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8z", 13)}AI Studio`;
      btn.title = this._t("Auf Home Assistant Design umschalten", "Switch to Home Assistant theme");
    }
  }

  _renderAgentButton() {
    const btn = this.shadowRoot?.getElementById("hagent");
    if (!btn) return;
    btn.classList.toggle("on", this._agentMode);
    btn.innerHTML = `${icon("M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z", 13)}Agent`;
    btn.title = this._agentMode
      ? this._t("Zurück zum AI Studio", "Back to AI Studio")
      : this._t("Agent-Chat öffnen", "Open Agent chat");
  }

  _savedTab() {
    try {
      const t = localStorage.getItem("ai_studio_panel_tab");
      if (TABS.some((x) => x.id === t)) return t;
    } catch (_e) {
      /* ignore */
    }
    return "studio";
  }

  _ws(type, data = {}) {
    const msg = { type, ...data };
    const noEntry = new Set([
      "ai_plugin/entries",
      "ai_plugin/mcp/preset",
      "ai_plugin/memory/forget",
      "ai_plugin/memory/edit",
      "ai_plugin/agent/list",
      "ai_plugin/agent/get",
      "ai_plugin/agent/create",
      "ai_plugin/agent/update",
      "ai_plugin/agent/delete",
      "ai_plugin/agent/settings/get",
      "ai_plugin/agent/settings/save",
    ]);
    if (this._entryId && !("entry_id" in msg) && !noEntry.has(type)) {
      msg.entry_id = this._entryId;
    }
    return this._hass.callWS(msg);
  }

  _confirm(title, text, okLabel, danger = false) {
    const confirmLabel = okLabel || this._t("Bestätigen", "Confirm");
    return new Promise((resolve) => {
      this._confirmResolve = resolve;
      const box = this.shadowRoot.getElementById("modal-slot");
      box.innerHTML = `
        <div class="overlay">
          <div class="modal">
            <h3>${esc(title)}</h3>
            <div class="small" style="font-size:13.5px; color:var(--text);">${esc(text)}</div>
            <div class="row" style="justify-content:flex-end;">
              <button class="btn ghost sm" data-act="confirm-no">${this._t("Abbrechen", "Cancel")}</button>
              <button class="btn ${danger ? "danger" : "mag"} sm" data-act="confirm-yes">${esc(confirmLabel)}</button>
            </div>
          </div>
        </div>`;
    });
  }

  _closeConfirm(answer) {
    const box = this.shadowRoot.getElementById("modal-slot");
    if (box) box.innerHTML = "";
    if (this._confirmResolve) {
      const fn = this._confirmResolve;
      this._confirmResolve = null;
      fn(answer);
    }
  }

  async _boot() {
    this._applyTheme(this._savedTheme(), false);
    this._renderShell();
    this._renderThemeButton();
    this._renderAgentButton();
    try {
      this._entries = await this._ws("ai_plugin/entries");
      const loaded = this._entries.find((e) => e.loaded);
      this._entryId = (loaded || this._entries[0] || {}).entry_id || null;
    } catch (e) {
      this._fatal(e);
      return;
    }
    if (!this._entryId || !this._entries.some((e) => e.loaded)) {
      this._fatal({
        message: this._t(
          "Keine geladene AI-Plugin-Instanz gefunden. Prüfe Einstellungen → Geräte & Dienste.",
          "No loaded AI Plugin entry found. Check Settings → Devices & services."
        ),
      });
      return;
    }
    await this._loadAll();
  }

  async _loadAll() {
    await Promise.all([this._loadStatus(), this._loadSettings(), this._loadCoreStatus()]);
    if (!this._coreEnabled() && this._memSub.startsWith("core_")) {
      this._memSub = "plugin";
    }
    this._render();
    if (!this._agentMode) {
      this._loadTabData();
    }
  }

  _coreEnabled() {
    if (this._coreStatus && typeof this._coreStatus.enabled === "boolean") {
      return this._coreStatus.enabled;
    }
    return Boolean(this._status?.ai_core?.enabled);
  }

  async _loadStatus() {
    try {
      this._status = await this._ws("ai_plugin/status");
    } catch (e) {
      this._status = { error: e.message || String(e) };
    }
  }

  async _loadSettings() {
    try {
      const res = await this._ws("ai_plugin/settings", { language: this._hass.language });
      const sections = {};
      for (const s of res.sections) sections[s.id] = s;
      this._settings = sections;
      const theme = sections.system_fallback?.values?.panel_theme;
      if (theme && !this._hasLocalTheme()) {
        this._applyTheme(theme, false);
      }
    } catch (e) {
      this._toast(`${this._t("Einstellungen", "Settings")}: ${e.message || e}`, true);
    }
  }

  async _loadCoreStatus() {
    try {
      this._coreStatus = await this._ws("ai_plugin/core/status");
    } catch (e) {
      this._coreStatus = { enabled: this._coreEnabled(), online: false, error: e.message || String(e) };
    }
  }

  async _loadCoreDetails() {
    await this._loadCoreStatus();
    if (!this._coreStatus?.online) {
      this._renderMain();
      return;
    }
    const jobs = [];
    if (this._coreSub === "config" || this._coreSub === "prompt" || this._coreSub === "security") {
      jobs.push(
        this._ws("ai_plugin/core/config")
          .then((r) => {
            this._coreConfig = r.config;
          })
          .catch(() => {})
      );
    }
    if (this._coreSub === "config") {
      jobs.push(
        this._ws("ai_plugin/core/ollama/models")
          .then((r) => {
            this._coreModels = r.installed || [];
          })
          .catch(() => {})
      );
      jobs.push(
        this._ws("ai_plugin/core/ollama/engine")
          .then((r) => {
            this._coreEngine = r;
            this._coreEngineError = null;
            this._coreEngineWasRestarting = Boolean(r?.restarting);
          })
          .catch((e) => {
            this._coreEngine = null;
            this._coreEngineError = e.message || String(e);
          })
      );
    }
    if (this._coreSub === "security") {
      jobs.push(
        this._ws("ai_plugin/core/secrets")
          .then((r) => {
            this._coreSecrets = r.secrets || {};
          })
          .catch(() => {})
      );
    }
    if (this._coreSub === "logs") {
      jobs.push(
        this._ws("ai_plugin/core/logs", { limit: 180 })
          .then((r) => {
            this._coreLogs = r.entries || [];
          })
          .catch(() => {})
      );
    }
    if (this._coreSub === "inspector") {
      jobs.push(
        this._ws("ai_plugin/core/debug/prompts")
          .then((r) => {
            this._corePrompts = r.entries || [];
            this._corePromptError = null;
            if (this._corePromptIdx >= this._corePrompts.length) {
              this._corePromptIdx = 0;
            }
          })
          .catch((e) => {
            this._corePromptError = e.message || String(e);
          })
      );
    }
    await Promise.all(jobs);
    this._renderMain();
  }

  async _loadCoreMemory(rerenderListOnly = false) {
    const reqId = ++this._coreMemReqId;
    const sub = this._memSub;
    this._coreMemError = null;

    if (!this._coreEnabled() || !this._coreStatus?.online) {
      this._coreMemData = { total: 0, items: [] };
      if (rerenderListOnly) this._renderCoreMemListOnly();
      else this._renderMain();
      return;
    }

    try {
      let data = { total: 0, items: [] };
      if (sub === "core_buffer") {
        data = await this._ws("ai_plugin/core/memory/buffer", {
          q: this._coreMemSearch,
          archived: this._coreBufFilter,
          limit: 120,
        });
      } else if (sub === "core_diary") {
        data = await this._ws("ai_plugin/core/memory/diary", {
          q: this._coreMemSearch,
          limit: 80,
        });
      } else if (sub === "core_graph") {
        data = await this._ws("ai_plugin/core/memory/graph", {
          q: this._coreMemSearch,
          limit: 200,
        });
      }
      if (reqId !== this._coreMemReqId || this._memSub !== sub) return;
      this._coreMemData = data;
    } catch (e) {
      if (reqId !== this._coreMemReqId || this._memSub !== sub) return;
      this._coreMemData = { total: 0, items: [] };
      this._coreMemError = e.message || String(e);
      this._toast(`AI Core Memory: ${this._coreMemError}`, true);
    }

    if (rerenderListOnly) this._renderCoreMemListOnly();
    else this._renderMain();
  }

  async _loadTabData() {
    if (this._agentMode) return;
    const t = this._tab;
    try {
      if (t === "aicore") {
        await this._loadCoreDetails();
        return;
      }
      if (t === "voice") this._voice = await this._ws("ai_plugin/voice");
      if (t === "memory") {
        await this._loadCoreStatus();
        if (this._memSub === "plugin") {
          this._memory = await this._ws("ai_plugin/memory");
        } else {
          await this._loadCoreMemory(false);
          return;
        }
      }
      if (t === "tools" && !this._mcpEdit) {
        this._mcp = await this._ws("ai_plugin/mcp");
        this._mcpEdit = JSON.parse(JSON.stringify(this._mcp.servers));
      }
    } catch (e) {
      this._toast(e.message || String(e), true);
    }
    this._renderMain();
  }

  async _tick() {
    if (document.visibilityState !== "visible" || !this._entryId || this._busy || this._agentMode) return;
    if (this._tab === "studio") {
      await Promise.all([this._loadStatus(), this._loadCoreStatus()]);
      this._renderMain();
      this._renderHeaderStatus();
    } else if (
      this._tab === "aicore" &&
      this._coreSub === "config" &&
      this._coreEnabled() &&
      (this._coreEngine?.restarting || this._coreStatus?.data?.ollama?.restarting || this._coreEngineWasRestarting)
    ) {
      try {
        const [st, eng] = await Promise.all([
          this._ws("ai_plugin/core/status"),
          this._ws("ai_plugin/core/ollama/engine"),
        ]);
        this._coreStatus = st;
        this._coreEngine = eng;
        this._coreEngineError = null;
        const stillRestarting = Boolean(eng?.restarting || st?.data?.ollama?.restarting);
        if (this._coreEngineWasRestarting && !stillRestarting) {
          this._coreEngineWasRestarting = false;
          this._coreEngineRestartRequired = false;
          this._toast(
            st?.data?.ollama?.reachable
              ? this._t("Ollama KI-Engine ist nach dem Neustart wieder bereit!", "Ollama AI engine is back online after restart!")
              : this._t("Ollama-Neustart beendet — bitte Status prüfen.", "Ollama restart finished — please check status."),
            !st?.data?.ollama?.reachable
          );
          try {
            const mr = await this._ws("ai_plugin/core/ollama/models");
            this._coreModels = mr.installed || [];
          } catch (_e) {
            /* ignore */
          }
        }
        this._renderHeaderStatus();
        this._renderMain();
      } catch (_e) {
        /* ignore transient poll error */
      }
    } else if (this._tab === "aicore" && this._coreSub === "logs" && this._coreEnabled()) {
      try {
        const r = await this._ws("ai_plugin/core/logs", { limit: 180 });
        this._coreLogs = r.entries || [];
        this._renderCoreLogsOnly();
      } catch (_e) {
        /* ignore transient poll error */
      }
    } else if (this._tab === "aicore" && this._coreSub === "inspector" && this._coreEnabled()) {
      try {
        const r = await this._ws("ai_plugin/core/debug/prompts");
        const next = r.entries || [];
        const prevTopId = this._corePrompts[0]?.id;
        const nextTopId = next[0]?.id;
        if (nextTopId && nextTopId !== prevTopId) {
          if (this._corePromptIdx > 0 && prevTopId) {
            const shifted = next.findIndex((x) => x.id === prevTopId);
            this._corePromptIdx = shifted >= 0 ? shifted : 0;
          }
          this._corePrompts = next;
          this._corePromptError = null;
          this._renderMain();
        }
      } catch (_e) {
        /* ignore transient poll error */
      }
    }
  }

  // ── Shell & Header ─────────────────────────────────────────────────────

  _renderShell() {
    this.shadowRoot.innerHTML = `
      <style>${STYLE}</style>
      <div class="page-wrap">
        <header>
          <button class="menu" data-act="menu" title="${this._t("Menü", "Menu")}">${icon("M3 6h18M3 12h18M3 18h18", 22)}</button>
          <div class="brand-mark">AI</div>
          <div class="brand">
            <h1>AI Studio</h1>
            <small id="sub">AI Plugin &amp; AI Core Control Center</small>
          </div>
          <div class="hspace"></div>
          <span id="entrysel"></span>
          <button type="button" class="pill agent-btn" id="hagent" data-act="toggle-agent"></button>
          <button type="button" class="pill theme-btn" id="htheme" data-act="toggle-theme" title="${this._t("Design wechseln", "Switch theme")}"></button>
          <span class="pill" id="hcore"><span class="dot"></span>Core</span>
          <span class="pill" id="hstatus"><span class="dot"></span>${this._t("Verbinde", "Linking")}</span>
        </header>
        <nav id="nav"></nav>
        <main id="main"><div class="loading">${this._t("Initialisiere AI Studio…", "Initialising AI Studio…")}</div></main>
      </div>
      <div id="savebar"></div>
      <div id="toast"></div>
      <div id="modal-slot"></div>`;
    const root = this.shadowRoot;
    root.addEventListener("click", (e) => this._onClick(e));
    root.addEventListener("input", (e) => this._onInput(e, false));
    root.addEventListener("change", (e) => this._onInput(e, true));
    root.addEventListener("keydown", (e) => this._onKeyDown(e));
    root.addEventListener("paste", (e) => this._onPaste(e));
    root.addEventListener("dragover", (e) => {
      if (!this._agentMode) return;
      const pane = e.target.closest?.(".agent-main");
      if (pane) {
        e.preventDefault();
        pane.classList.add("drag-over");
      }
    });
    root.addEventListener("dragleave", (e) => {
      const pane = e.target.closest?.(".agent-main");
      if (pane && !pane.contains(e.relatedTarget)) pane.classList.remove("drag-over");
    });
    root.addEventListener("drop", (e) => {
      if (!this._agentMode) return;
      const pane = e.target.closest?.(".agent-main");
      if (!pane) return;
      e.preventDefault();
      pane.classList.remove("drag-over");
      if (e.dataTransfer?.files?.length) this._handleUploadFiles(e.dataTransfer.files);
    });
  }

  _fatal(e) {
    this.shadowRoot.getElementById("main").innerHTML =
      `<div class="card"><h2>Offline</h2><div class="sub">${esc(e.message || e)}</div></div>`;
  }

  _render() {
    this._renderNav();
    this._renderHeaderStatus();
    this._renderMain();
  }

  _renderNav() {
    const nav = this.shadowRoot.getElementById("nav");
    nav.innerHTML = TABS.map((t) => {
      const dirty = this._tabDirty(t.id);
      return `<button data-tab="${t.id}" class="${this._tab === t.id ? "on" : ""}">${icon(t.icon, 16)}${t.label}${dirty ? '<span class="badge"></span>' : ""}</button>`;
    }).join("");
    const sel = this.shadowRoot.getElementById("entrysel");
    if (this._entries.length > 1) {
      sel.innerHTML = `<select class="entry" data-act="entry">${this._entries
        .map((e) => `<option value="${esc(e.entry_id)}" ${e.entry_id === this._entryId ? "selected" : ""}>${esc(e.title)}</option>`)
        .join("")}</select>`;
    } else {
      sel.innerHTML = "";
    }
  }

  _health() {
    const s = this._status;
    if (!s || s.error) return ["bad", this._t("Kein Link", "No link")];
    if (s.offline_for_s > 0) return ["warn", this._t("Assist Fallback", "Assist fallback")];
    if (!s.health || !s.health.reachable) return ["bad", this._t("Modell Offline", "Model offline")];
    if (s.health.model_listed === false) return ["warn", this._t("Modell fehlt", "Model missing")];
    return ["ok", "Online"];
  }

  _renderHeaderStatus() {
    this._renderThemeButton();
    this._renderAgentButton();

    const [cls, text] = this._health();
    const el = this.shadowRoot.getElementById("hstatus");
    if (el) el.innerHTML = `<span class="dot ${cls}"></span>${esc(text)}`;

    const cel = this.shadowRoot.getElementById("hcore");
    if (cel) {
      if (!this._coreEnabled()) {
        cel.innerHTML = `<span class="dot"></span>${this._t("Core Aus", "Core Off")}`;
      } else if (this._coreStatus?.online) {
        const ol = this._coreStatus.data?.ollama;
        const restarting = Boolean(ol?.restarting || this._coreEngine?.restarting);
        const label = restarting
          ? this._t("Core · Neustart", "Core · Restart")
          : ol?.active_model_loaded
            ? "Core · VRAM"
            : "Core · Online";
        cel.innerHTML = `<span class="dot ${restarting ? "warn" : "cyan"}"></span>${label}`;
      } else {
        cel.innerHTML = `<span class="dot warn"></span>${this._t("Core Schläft", "Core Sleeping")}`;
      }
    }

    const sub = this.shadowRoot.getElementById("sub");
    if (sub && this._status) {
      const ver = this._status.version ? `v${this._status.version}` : "";
      const mod = this._status.model || this._t("kein Modell", "no model");
      sub.textContent = `${mod}${ver ? ` · ${ver}` : ""}`;
    }
  }

  _renderMain() {
    const main = this.shadowRoot.getElementById("main");
    if (!main || !this._settings) return;
    if (this._agentMode) {
      this._codeBlocks = [];
      main.innerHTML = this._viewAgent();
      this._renderSaveBar();
      return;
    }
    const scrollY = this.scrollTop;
    const views = {
      studio: () => this._viewStudio(),
      aicore: () => this._viewAICore(),
      model: () => this._viewModel(),
      dialog: () => this._viewDialog(),
      voice: () => this._viewVoice(),
      memory: () => this._viewMemory(),
      tools: () => this._viewTools(),
    };
    main.innerHTML = (views[this._tab] || views.studio)();
    this.scrollTop = scrollY;
    this._renderSaveBar();
  }

  _renderSaveBar() {
    const bar = this.shadowRoot.getElementById("savebar");
    if (this._agentMode) {
      bar.innerHTML = "";
      return;
    }
    const dirty = Object.keys(this._edits).filter((k) => Object.keys(this._edits[k]).length);
    const mcpDirty = this._mcpDirty();
    if (!dirty.length && !mcpDirty) {
      bar.innerHTML = "";
      return;
    }
    const names = dirty.map((d) => (this._settings[d] && this._settings[d].title) || d);
    if (mcpDirty) names.push(this._t("MCP-Server", "MCP servers"));
    bar.innerHTML = `<div class="savebar">
      <span>${this._t("Ungespeichert", "Unsaved")}</span>
      <div class="small">${esc(names.join(" · "))}</div>
      <button class="btn ghost sm" data-act="discard">${this._t("Verwerfen", "Discard")}</button>
      <button class="btn sm" data-act="saveall" ${this._busy ? "disabled" : ""}>${this._busy ? this._t("Speichere…", "Saving…") : this._t("Speichern", "Save")}</button>
    </div>`;
  }

  _tabDirty(tab) {
    const map = {
      aicore: ["ai_core"],
      model: ["provider", "llm_settings"],
      dialog: ["vision_audio", "system_fallback"],
      voice: ["voice"],
      memory: ["memory"],
      tools: ["tools", "web_search", "admin_mcp"],
    };
    if (tab === "tools" && this._mcpDirty()) return true;
    return (map[tab] || []).some((s) => this._edits[s] && Object.keys(this._edits[s]).length);
  }

  // ── Events ─────────────────────────────────────────────────────────────

  _onKeyDown(e) {
    if (e.target.id === "rename-input") {
      if (e.key === "Enter") {
        e.preventDefault();
        this._submitRenameModal();
      } else if (e.key === "Escape") {
        e.preventDefault();
        this._closeRenameModal();
      }
      return;
    }
    if (e.target.id === "ag-set-max-chats" || e.target.id === "ag-set-max-messages") {
      if (e.key === "Enter") {
        e.preventDefault();
        this._submitAgentSettingsModal();
      } else if (e.key === "Escape") {
        e.preventDefault();
        this._closeAgentSettingsModal();
      }
      return;
    }
    if (e.target.id === "ag-input" && e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      this._sendAgentMessage();
    }
  }

  _onPaste(e) {
    if (!this._agentMode) return;
    const files = e.clipboardData?.files;
    if (files && files.length) {
      e.preventDefault();
      this._handleUploadFiles(files);
    }
  }

  _onInput(e, isChange) {
    const t = e.target;

    // Agent live inputs
    if (t.id === "ag-input") {
      this._agentDraft = t.value;
      t.style.height = "auto";
      t.style.height = `${Math.min(210, Math.max(56, t.scrollHeight))}px`;
      return;
    }
    if (t.id === "ag-set-max-chats") {
      this._updateAgentSettingsWarning();
      return;
    }
    if (t.id === "ag-file" && isChange) {
      if (t.files?.length) this._handleUploadFiles(t.files);
      t.value = "";
      return;
    }
    if (t.id === "ag-mem-toggle" && isChange) {
      this._agentMemory = t.checked;
      if (this._agentChat) {
        this._agentChat.memory = this._agentMemory;
        this._ws("ai_plugin/agent/update", {
          chat_id: this._agentChat.id,
          memory: this._agentMemory,
        })
          .then((r) => {
            if (r?.chat) {
              this._upsertAgentSummary(r.chat);
              this._renderAgentSidebarOnly();
            }
          })
          .catch(() => {});
      }
      this._renderMain();
      return;
    }

    // AI Core live inputs (keep focus intact)
    if (t.id === "cc-unlock-embed") {
      const inp = this.shadowRoot.getElementById("cc-embed_model");
      if (inp) inp.disabled = !t.checked;
      return;
    }
    if (t.id === "cc-archiver_prompt") {
      const chips = this.shadowRoot.getElementById("cc-prompt-chips");
      if (chips) chips.innerHTML = this._promptChipsHtml(t.value);
      return;
    }
    if (t.id === "cc-log-search") {
      this._logFilter = t.value;
      this._renderCoreLogsOnly();
      return;
    }
    if (t.id === "cc-log-level" && isChange) {
      this._logLevel = t.value;
      this._renderCoreLogsOnly();
      return;
    }
    if (t.id === "cc-insp-select" && isChange) {
      this._corePromptIdx = parseInt(t.value, 10) || 0;
      this._renderMain();
      return;
    }
    if (t.id === "cm-search") {
      this._coreMemSearch = t.value;
      clearTimeout(this._cmTimer);
      this._cmTimer = setTimeout(() => this._loadCoreMemory(true), 240);
      return;
    }
    if (t.id === "cm-buf-filter" && isChange) {
      this._coreBufFilter = t.value;
      this._loadCoreMemory(true);
      return;
    }

    if (t.dataset.act === "entry" && isChange) {
      this._entryId = t.value;
      this._edits = {};
      this._mcpEdit = null;
      this._voice = this._memory = this._mcp = null;
      this._coreMemData = null;
      this._coreEngine = null;
      this._coreEngineError = null;
      this._coreEngineRestartRequired = false;
      this._coreEngineBusy = false;
      this._coreEngineWasRestarting = false;
      this._loadAll();
      return;
    }
    if (t.dataset.act === "presetpick" && isChange) {
      this._presetPick = t.value || null;
      const p = this._mcp && this._mcp.presets.find((x) => x.key === t.value);
      if (p && !p.needs_value) this._addPreset(p.key);
      else this._renderMain();
      return;
    }
    if (t.dataset.mcp !== undefined) {
      const s = this._mcpEdit[+t.dataset.mcp];
      if (t.dataset.env !== undefined) {
        const env = s.env[+t.dataset.env];
        if (t.dataset.ef === "name") {
          if (env.from === undefined && env.is_set) env.from = env.name;
          env.name = t.value;
        } else env.value = t.value;
      } else if (t.dataset.mf === "args") s.args = t.value.split(/\s+/).filter(Boolean);
      else s[t.dataset.mf] = t.value;
      s._dirty = true;
      this._renderSaveBar();
      this._renderNav();
      return;
    }

    const sid = t.dataset.s, name = t.dataset.f, kind = t.dataset.k;
    if (!sid || !name || !kind) return;
    let value;
    if (kind === "bool") value = t.checked;
    else if (kind === "num") {
      value = t.value === "" ? null : Number(t.value);
      t.parentElement.querySelectorAll(`[data-f="${CSS.escape(name)}"]`).forEach((x) => {
        if (x !== t) x.value = t.value;
      });
    } else value = t.value;

    this._setEdit(sid, name, value);
    if (kind === "bool" || isChange) {
      const field = t.closest(".field");
      if (field) field.classList.add("dirty");
    }
  }

  _setEdit(sid, name, value) {
    const orig = this._settings[sid] ? this._settings[sid].values[name] : undefined;
    this._edits[sid] = this._edits[sid] || {};
    const same =
      JSON.stringify(orig ?? null) === JSON.stringify(value ?? null) ||
      (orig === undefined && value === "");
    const f = this._settings[sid] && this._settings[sid].fields.find((x) => x.name === name);
    if (f && f.secret ? value === "" : same) delete this._edits[sid][name];
    else this._edits[sid][name] = value;
    if (!Object.keys(this._edits[sid]).length) delete this._edits[sid];
    if (sid === "system_fallback" && name === "panel_theme") {
      this._applyTheme(value, true);
    }
    this._renderSaveBar();
    this._renderNav();
  }

  async _onClick(e) {
    const t = e.target.closest("[data-act],[data-tab],[data-coresub],[data-memsub]");
    if (this._modelOpen && !e.target.closest(".combo")) {
      this._modelOpen = false;
      this._renderMain();
    }
    if (!t) return;

    if (t.dataset.tab) {
      this._tab = t.dataset.tab;
      if (this._tab === "memory" && this._memSub !== "plugin") {
        this._coreMemData = null;
        this._coreMemError = null;
      }
      try {
        localStorage.setItem("ai_studio_panel_tab", this._tab);
      } catch (_e) {
        /* ignore */
      }
      this._renderNav();
      this._renderMain();
      this._loadTabData();
      if (this._tab === "studio") this._tick();
      return;
    }

    if (t.dataset.coresub) {
      this._coreSub = t.dataset.coresub;
      this._renderMain();
      await this._loadCoreDetails();
      return;
    }

    if (t.dataset.memsub) {
      this._memSub = t.dataset.memsub;
      this._coreMemData = null;
      this._coreMemError = null;
      this._renderMain();
      await this._loadTabData();
      return;
    }

    const act = t.dataset.act;
    if (act === "confirm-yes") return this._closeConfirm(true);
    if (act === "confirm-no") return this._closeConfirm(false);
    if (act === "rename-save") return await this._submitRenameModal();
    if (act === "rename-cancel") return this._closeRenameModal();
    if (act === "ag-settings") return await this._openAgentSettingsModal();
    if (act === "ag-settings-save") return await this._submitAgentSettingsModal();
    if (act === "ag-settings-cancel") return this._closeAgentSettingsModal();

    if (act === "toggle-agent") {
      if (this._agentMode) this._closeAgentMode();
      else await this._openAgentMode();
      return;
    }

    if (act === "toggle-theme") {
      const next = this._theme === "home_assistant" ? "ai_studio" : "home_assistant";
      this._applyTheme(next, true);
      this._toast(
        next === "home_assistant"
          ? this._t("Design: Home Assistant", "Theme: Home Assistant")
          : this._t("Design: AI Studio Glas", "Theme: AI Studio Glass")
      );
      return;
    }

    // ── Agent / Chat Actions ─────────────────────────────────────────────
    if (act === "ag-new") {
      await this._newAgentChat();
      return;
    } else if (act === "ag-select") {
      await this._selectAgentChat(t.dataset.id);
      return;
    } else if (act === "ag-rename") {
      e.stopPropagation();
      this._openRenameModal(t.dataset.id);
      return;
    } else if (act === "ag-del") {
      e.stopPropagation();
      await this._deleteAgentChat(t.dataset.id);
      return;
    } else if (act === "ag-side") {
      this._agentSideOpen = !this._agentSideOpen;
      this._renderMain();
      return;
    } else if (act === "ag-img-pick") {
      this.shadowRoot.getElementById("ag-file")?.click();
      return;
    } else if (act === "ag-img-rm") {
      this._agentPendingImgs.splice(+t.dataset.i, 1);
      this._renderPendingAttachmentsOnly();
      return;
    } else if (act === "ag-file-rm") {
      this._agentPendingFiles.splice(+t.dataset.i, 1);
      this._renderPendingAttachmentsOnly();
      return;
    } else if (act === "ag-send") {
      await this._sendAgentMessage();
      return;
    } else if (act === "ag-stop") {
      this._stopAgentStream();
      this._toast(this._t("Generierung gestoppt.", "Generation stopped."));
      this._renderMain();
      return;
    } else if (act === "copy-code") {
      const code = this._codeBlocks[+t.dataset.idx];
      if (code !== undefined) {
        const ok = await this._copyText(code);
        this._toast(ok ? this._t("Code kopiert!", "Code copied!") : this._t("Kopieren fehlgeschlagen.", "Copy failed."), !ok);
      }
      return;
    }

    if (act === "menu") {
      this.dispatchEvent(new Event("hass-toggle-menu", { bubbles: true, composed: true }));
    } else if (act === "recheck") {
      await Promise.all([
        this._ws("ai_plugin/status", { refresh: true })
          .then((r) => (this._status = r))
          .catch((err) => (this._status = { error: err.message || String(err) })),
        this._loadCoreStatus(),
      ]);
      this._renderMain();
      this._renderHeaderStatus();
    } else if (act === "reload") {
      const ok = await this._confirm(
        this._t("AI Plugin neu laden?", "Reload AI Plugin?"),
        this._t("Laufende Sprachgespräche werden dabei kurz unterbrochen.", "A conversation in progress will be interrupted."),
        this._t("Neu laden", "Reload")
      );
      if (!ok) return;
      try {
        await this._ws("ai_plugin/reload");
        this._toast(this._t("AI Plugin neu geladen.", "AI Plugin reloaded."));
      } catch (err) {
        this._toast(err.message || String(err), true);
      }
      setTimeout(() => this._loadAll(), 1600);
    } else if (act === "discard") {
      this._applyTheme(this._settings?.system_fallback?.values?.panel_theme || "ai_studio", true);
      this._edits = {};
      this._errors = {};
      if (this._mcp) this._mcpEdit = JSON.parse(JSON.stringify(this._mcp.servers));
      this._mcpErrors = null;
      this._render();
    } else if (act === "saveall") {
      await this._saveAll();
    } else if (act === "clearsecret") {
      this._edits[t.dataset.s] = this._edits[t.dataset.s] || {};
      this._edits[t.dataset.s][t.dataset.f] = "";
      this._renderMain();
      this._renderNav();
    } else if (act === "devtoggle") {
      e.preventDefault();
      const cur = this._value(t.dataset.s, t.dataset.f);
      const set = new Set(Array.isArray(cur) ? cur : []);
      if (set.has(t.dataset.id)) set.delete(t.dataset.id);
      else set.add(t.dataset.id);
      this._setEdit(t.dataset.s, t.dataset.f, [...set]);
      this._renderMain();
    } else if (act === "scan") {
      this._models = null;
      this._modelOpen = true;
      this._renderMain();
      await this._scanModels();
    } else if (act === "modellist") {
      this._modelOpen = !this._modelOpen;
      this._renderMain();
      if (this._modelOpen && !this._models) await this._scanModels();
    } else if (act === "pickmodel") {
      this._setEdit("provider", "model", t.dataset.m);
      this._modelOpen = false;
      this._renderMain();
    }

    // ── AI Core Actions ──────────────────────────────────────────────────
    else if (act === "core-test") {
      const url = this._value("ai_core", "ai_core_url") || "";
      const api_prefix = this._value("ai_core", "ai_core_api_prefix") || "/api/admin/v1";
      const api_key = this._edits.ai_core?.ai_core_api_key;
      this._toast(this._t("Teste AI Core Verbindung…", "Testing AI Core connection…"));
      try {
        const r = await this._ws("ai_plugin/core/test", {
          url,
          api_prefix,
          ...(api_key ? { api_key } : {}),
        });
        this._coreTestResult = r.ok
          ? { ok: true, msg: `${this._t("Verbunden", "Connected")}: ${r.manifest?.display_name || r.manifest?.service || "AI Core"} v${r.manifest?.version || "?"}` }
          : { ok: false, msg: r.error || this._t("Fehlgeschlagen", "Failed") };
      } catch (err) {
        this._coreTestResult = { ok: false, msg: err.message || String(err) };
      }
      this._renderMain();
    } else if (act === "core-wol") {
      try {
        const r = await this._ws("ai_plugin/core/wol");
        this._toast(this._t(`Wake-on-LAN Paket an ${r.mac} gesendet!`, `Wake-on-LAN packet sent to ${r.mac}!`));
      } catch (err) {
        this._toast(err.message || String(err), true);
      }
    } else if (act === "core-load") {
      this._toast(this._t("Lade Modell in den VRAM…", "Loading model into VRAM…"));
      try {
        const r = await this._ws("ai_plugin/core/ollama/load");
        this._toast(this._t(`Modell ${r.model} im VRAM geladen!`, `Model ${r.model} loaded into VRAM!`));
        await this._loadCoreStatus();
        this._renderMain();
        this._renderHeaderStatus();
      } catch (err) {
        this._toast(err.message || String(err), true);
      }
    } else if (act === "core-unload") {
      try {
        const r = await this._ws("ai_plugin/core/ollama/unload");
        this._toast(this._t(`Modell ${r.model} aus dem VRAM entladen.`, `Model ${r.model} unloaded from VRAM.`));
        await this._loadCoreStatus();
        this._renderMain();
        this._renderHeaderStatus();
      } catch (err) {
        this._toast(err.message || String(err), true);
      }
    } else if (act === "core-engine-refresh") {
      try {
        const r = await this._ws("ai_plugin/core/ollama/engine");
        this._coreEngine = r;
        this._coreEngineError = null;
        this._coreEngineWasRestarting = Boolean(r?.restarting);
        this._toast(this._t("Ollama-Engine-Status aktualisiert.", "Ollama engine status refreshed."));
      } catch (err) {
        this._coreEngineError = err.message || String(err);
        this._toast(this._coreEngineError, true);
      }
      this._renderMain();
    } else if (act === "core-engine-save") {
      const g = (id) => this.shadowRoot.getElementById(`ce-${id}`);
      const doRestart = t.dataset.restart === "1";
      const faEl = g("flash_attention");
      const kvEl = g("kv_cache_type");
      const parEl = g("num_parallel");
      const maxEl = g("max_loaded_models");
      if (!faEl || !kvEl || !parEl || !maxEl) return;

      const kv_cache_type = kvEl.value;
      const num_parallel = parseInt(parEl.value, 10);
      const max_loaded_models = parseInt(maxEl.value, 10);
      if (Number.isNaN(num_parallel) || num_parallel < 1 || num_parallel > 8) {
        this._toast(this._t("Parallele Anfragen müssen zwischen 1 und 8 liegen.", "Parallel requests must be between 1 and 8."), true);
        return;
      }
      if (Number.isNaN(max_loaded_models) || max_loaded_models < 1 || max_loaded_models > 4) {
        this._toast(this._t("Max. geladene Modelle müssen zwischen 1 und 4 liegen.", "Max loaded models must be between 1 and 4."), true);
        return;
      }

      if (doRestart) {
        const ok = await this._confirm(
          this._t("Engine speichern & Ollama neu starten?", "Save engine & restart Ollama?"),
          this._t(
            "Die NSSM-Parameter von OllamaService werden aktualisiert und Ollama wird im Hintergrund neu gestartet. AI Core bleibt dabei online.",
            "OllamaService NSSM variables will be updated and Ollama restarts in the background. AI Core stays online."
          ),
          this._t("Speichern & Neustart", "Save & Restart"),
          true
        );
        if (!ok) return;
      }

      this._coreEngineBusy = true;
      this._renderMain();
      try {
        const r = await this._ws("ai_plugin/core/ollama/engine/save", {
          patch: {
            flash_attention: faEl.checked,
            kv_cache_type,
            num_parallel,
            max_loaded_models,
            restart: doRestart,
          },
        });
        this._coreEngine = r.engine || this._coreEngine;
        this._coreEngineError = null;
        this._coreEngineRestartRequired = Boolean(r.restart_required);
        this._coreEngineWasRestarting = Boolean(doRestart || r.engine?.restarting);
        this._toast(
          doRestart
            ? this._t("Engine-Werte gespeichert — OllamaService startet im Hintergrund neu…", "Engine settings saved — OllamaService is restarting in background…")
            : this._t("Engine-Parameter gespeichert (Ollama-Neustart nötig).", "Engine parameters saved (Ollama restart required).")
        );
      } catch (err) {
        this._toast(err.message || String(err), true);
      } finally {
        this._coreEngineBusy = false;
        this._renderHeaderStatus();
        this._renderMain();
      }
    } else if (act === "core-ollama-restart") {
      const ok = await this._confirm(
        this._t("Ollama-Dienst neu starten?", "Restart Ollama service?"),
        this._t(
          "Startet OllamaService über NSSM im Hintergrund neu (AI Core bleibt online). Laufende Inferenzen werden kurz unterbrochen.",
          "Restarts OllamaService via NSSM in the background (AI Core stays online). Running inferences will be briefly interrupted."
        ),
        this._t("Neu starten", "Restart now"),
        true
      );
      if (!ok) return;

      this._coreEngineBusy = true;
      this._renderMain();
      try {
        const r = await this._ws("ai_plugin/core/ollama/restart");
        this._coreEngineWasRestarting = Boolean(r?.restarting);
        if (this._coreEngine) this._coreEngine.restarting = Boolean(r?.restarting);
        this._toast(
          r?.status === "already_restarting"
            ? this._t("Ollama-Neustart läuft bereits…", "Ollama restart is already in progress…")
            : this._t("OllamaService startet im Hintergrund neu…", "OllamaService is restarting in background…")
        );
      } catch (err) {
        this._toast(err.message || String(err), true);
      } finally {
        this._coreEngineBusy = false;
        this._renderHeaderStatus();
        this._renderMain();
      }
    } else if (act === "core-action") {
      const action = t.dataset.action;
      if (action === "archive-now") this._toast(this._t("Starte Tagebuch-Archivar…", "Starting diary archiver…"));
      try {
        const r = await this._ws("ai_plugin/core/action", { action });
        if (action === "archive-now") {
          this._toast(
            r.status === "nothing_to_archive"
              ? this._t("Alles aktuell — keine offenen Buffer-Nachrichten.", "Up to date — no pending buffer messages.")
              : this._t(`Archiviert: ${r.processed || 0} Nachrichten (${r.facts_saved || 0} Fakten).`, `Archived: ${r.processed || 0} messages (${r.facts_saved || 0} facts).`)
          );
        } else if (action === "push-ha") {
          this._toast(
            r.ok
              ? this._t("HA-Sensoren synchronisiert.", "HA sensors synced.")
              : `${this._t("HA-Sync Hinweis", "HA sync warning")}: ${r.error || this._t("Token prüfen", "check token")}`,
            !r.ok
          );
        } else {
          this._toast(this._t("Aktion ausgeführt.", "Action completed."));
        }
        await this._loadCoreStatus();
        this._renderMain();
      } catch (err) {
        this._toast(err.message || String(err), true);
      }
    } else if (act === "core-sleep") {
      const mode = this._coreStatus?.data?.security?.sleep_mode || "shutdown";
      const ok = await this._confirm(
        this._t("AI Core schlafen legen?", "Put AI Core to sleep?"),
        this._t(
          `Offene Nachrichten werden erst archiviert, danach führt der Server "${mode}" aus.`,
          `Pending messages will be archived first, then the host executes "${mode}".`
        ),
        this._t("Schlafen legen", "Sleep now"),
        true
      );
      if (!ok) return;
      try {
        await this._ws("ai_plugin/core/action", { action: "sleep" });
        this._toast(this._t(`Sleep (${mode}) ausgelöst.`, `Sleep (${mode}) triggered.`));
      } catch (err) {
        this._toast(err.message || String(err), true);
      }
    } else if (act === "core-cfg-save") {
      const g = (id) => this.shadowRoot.getElementById(`cc-${id}`);
      const patch = {
        ollama_url: g("ollama_url").value.trim(),
        model_name: g("model_name").value.trim(),
        warmup_on_start: g("warmup_on_start").checked,
        qwen_tts_enabled: g("qwen_tts_enabled").checked,
        qwen_real_url: g("qwen_real_url").value.trim(),
        ha_enabled: g("ha_enabled").checked,
        ha_url: g("ha_url").value.trim(),
        half_life_days: parseFloat(g("half_life_days").value),
        top_diary_hits: parseInt(g("top_diary_hits").value, 10),
        vector_weight: parseFloat(g("vector_weight").value),
        bm25_weight: parseFloat(g("bm25_weight").value),
        vector_pool_size: parseInt(g("vector_pool_size").value, 10),
        recent_history_limit: parseInt(g("recent_history_limit").value, 10),
        graph_max_per_word: parseInt(g("graph_max_per_word").value, 10),
        graph_max_total: parseInt(g("graph_max_total").value, 10),
        ha_buffer_limit: parseInt(g("ha_buffer_limit").value, 10),
        archive_retention_limit: parseInt(g("archive_retention_limit").value, 10),
        idle_archive_seconds: parseInt(g("idle_archive_seconds").value, 10),
        idle_check_interval: parseInt(g("idle_check_interval").value, 10),
        archiver_timeout_seconds: parseInt(g("archiver_timeout_seconds").value, 10),
        sleep_mode: g("sleep_mode").value,
        assistant_name: g("assistant_name").value.trim() || "Alice",
        primary_speaker: g("primary_speaker").value.trim(),
        guest_speaker: g("guest_speaker").value.trim(),
        ephemeral_prefixes: parseList(g("ephemeral_prefixes").value),
        // --- Tool-Router & Token-Optimierung ---
        tool_router_enabled: g("tool_router_enabled").checked,
        tool_routing_mode: g("tool_routing_mode").value,
        tool_always_active: parseList(g("tool_always_active").value),
        tool_groups: g("tool_groups").value,
        tool_group_stickiness_turns: parseInt(g("tool_group_stickiness_turns").value, 10),
        tool_semantic_top_k: parseInt(g("tool_semantic_top_k").value, 10),
        tool_compress_descriptions: g("tool_compress_descriptions").checked,
        tool_max_desc_chars: parseInt(g("tool_max_desc_chars").value, 10),
        tool_compress_param_descriptions: g("tool_compress_param_descriptions").checked,
        tool_max_param_chars: parseInt(g("tool_max_param_chars").value, 10),
        server_host: g("server_host").value.trim(),
        server_port: parseInt(g("server_port").value, 10),
        chroma_path: g("chroma_path").value.trim(),
        chroma_collection: g("chroma_collection").value.trim(),
        kuzu_path: g("kuzu_path").value.trim(),
        db_name: g("db_name").value.trim(),
      };
      if (g("ollama_keep_alive")) {
        const ka = g("ollama_keep_alive").value.trim();
        patch.ollama_keep_alive = ka || "-1";
      }
      if (g("ollama_num_ctx")) {
        const ctx = parseInt(g("ollama_num_ctx").value, 10);
        if (!Number.isNaN(ctx) && ctx > 0) {
          patch.ollama_num_ctx = ctx;
        }
      }
      if (g("unlock-embed")?.checked) {
        patch.embed_model = g("embed_model").value.trim();
      }
      try {
        const r = await this._ws("ai_plugin/core/config/save", { patch });
        this._coreConfig = r.config;
        this._coreRestartFields = r.restart_required || [];
        this._toast(
          this._coreRestartFields.length
            ? this._t("Gespeichert (Neustart für Pfad/Port erforderlich).", "Saved (restart required for path/port changes).")
            : this._t("AI Core Konfiguration live übernommen!", "AI Core configuration applied live!")
        );
        this._renderMain();
      } catch (err) {
        this._toast(err.message || String(err), true);
      }
    } else if (act === "insert-ph") {
      const ta = this.shadowRoot.getElementById("cc-archiver_prompt");
      if (!ta) return;
      const ph = t.dataset.ph;
      const start = ta.selectionStart ?? ta.value.length;
      const end = ta.selectionEnd ?? ta.value.length;
      ta.value = ta.value.slice(0, start) + ph + ta.value.slice(end);
      ta.focus();
      ta.selectionStart = ta.selectionEnd = start + ph.length;
      const chips = this.shadowRoot.getElementById("cc-prompt-chips");
      if (chips) chips.innerHTML = this._promptChipsHtml(ta.value);
    } else if (act === "core-prompt-save") {
      const ta = this.shadowRoot.getElementById("cc-archiver_prompt");
      try {
        const r = await this._ws("ai_plugin/core/config/save", {
          patch: { archiver_prompt: ta ? ta.value : "" },
        });
        this._coreConfig = r.config;
        this._toast(this._t("Archivar-Prompt gespeichert!", "Archiver prompt saved!"));
      } catch (err) {
        this._toast(err.message || String(err), true);
      }
    } else if (act === "core-prompt-reset") {
      const ok = await this._confirm(
        this._t("Archivar-Prompt zurücksetzen?", "Reset archiver prompt?"),
        this._t("Der aktuelle Prompt wird durch die Standard-Vorlage ersetzt.", "The current prompt will be replaced with the default template."),
        this._t("Zurücksetzen", "Reset"),
        true
      );
      if (!ok) return;
      try {
        const r = await this._ws("ai_plugin/core/prompt/reset");
        if (this._coreConfig) this._coreConfig.archiver_prompt = r.archiver_prompt;
        this._toast(this._t("Archivar-Prompt zurückgesetzt.", "Archiver prompt reset."));
        this._renderMain();
      } catch (err) {
        this._toast(err.message || String(err), true);
      }
    } else if (act === "core-sec-save") {
      const g = (id) => this.shadowRoot.getElementById(`cs-${id}`);
      const patch = {
        protect_sleep: g("protect_sleep").checked,
        protect_wake: g("protect_wake").checked,
        protect_chat: g("protect_chat").checked,
        protect_tts: g("protect_tts").checked,
        protect_models: g("protect_models").checked,
        ip_whitelist_enabled: g("ip_whitelist_enabled").checked,
        ip_whitelist: parseList(g("ip_whitelist").value),
        trusted_proxies: parseList(g("trusted_proxies").value),
        allowed_origins: parseList(g("allowed_origins").value),
      };
      try {
        const r = await this._ws("ai_plugin/core/config/save", { patch });
        this._coreConfig = r.config;
        this._toast(this._t("Sicherheitseinstellungen auf AI Core aktualisiert!", "AI Core security settings updated!"));
      } catch (err) {
        this._toast(err.message || String(err), true);
      }
    } else if (act === "core-secret-set") {
      const key = t.dataset.key;
      const inp = this.shadowRoot.getElementById(key === "HA_TOKEN" ? "cs-ha-token" : "cs-admin-key");
      const val = (inp?.value || "").trim();
      if (key === "ADMIN_API_KEY" && val.length < 16) {
        this._toast(this._t("ADMIN_API_KEY muss mindestens 16 Zeichen lang sein.", "ADMIN_API_KEY must be at least 16 characters."), true);
        return;
      }
      try {
        const r = await this._ws("ai_plugin/core/secrets/set", { key, value: val });
        this._coreSecrets = r.secrets || this._coreSecrets;
        if (inp) inp.value = "";
        this._toast(
          r.ha_synced
            ? this._t(`${key} aktualisiert & automatisch in HA synchronisiert!`, `${key} updated & auto-synced to HA!`)
            : this._t(`${key} gespeichert!`, `${key} saved!`)
        );
        this._renderMain();
      } catch (err) {
        this._toast(err.message || String(err), true);
      }
    } else if (act === "core-secret-rotate") {
      const ok = await this._confirm(
        this._t("ADMIN_API_KEY rotieren?", "Rotate ADMIN_API_KEY?"),
        this._t(
          "Erzeugt einen neuen Key auf AI Core und übernimmt ihn automatisch in Home Assistant. Andere direkte Clients müssen den neuen Key eintragen.",
          "Generates a new key on AI Core and automatically syncs it to Home Assistant. Other direct clients will need the new key."
        ),
        this._t("Jetzt rotieren", "Rotate now"),
        true
      );
      if (!ok) return;
      try {
        const r = await this._ws("ai_plugin/core/secrets/rotate");
        this._coreSecrets = r.secrets || this._coreSecrets;
        this._rotatedKey = r.new_api_key || null;
        this._toast(this._t("Neuer ADMIN_API_KEY generiert & in HA gespeichert!", "New ADMIN_API_KEY generated & saved to HA!"));
        this._renderMain();
      } catch (err) {
        this._toast(err.message || String(err), true);
      }
    } else if (act === "core-manifest") {
      try {
        this._coreManifest = await this._ws("ai_plugin/core/manifest");
        this._renderMain();
      } catch (err) {
        this._toast(err.message || String(err), true);
      }
    } else if (act === "core-logs-refresh") {
      await this._loadCoreDetails();
    } else if (act === "core-insp-refresh") {
      await this._loadCoreDetails();
    } else if (act === "core-insp-copy") {
      await this._copyInspectorJson();
    } else if (act === "core-insp-clear") {
      const ok = await this._confirm(
        this._t("Prompt-Inspektor leeren?", "Clear prompt inspector?"),
        this._t("Alle mitgeschnittenen Ollama-Payloads aus dem RAM von AI Core entfernen?", "Remove all captured Ollama payloads from AI Core RAM?"),
        this._t("Leeren", "Clear"),
        true
      );
      if (!ok) return;
      try {
        await this._ws("ai_plugin/core/debug/prompts/clear");
        this._corePrompts = [];
        this._corePromptIdx = 0;
        this._toast(this._t("Prompt-Verlauf geleert.", "Prompt history cleared."));
        this._renderMain();
      } catch (err) {
        this._toast(err.message || String(err), true);
      }
    } else if (act === "core-models-refresh") {
      try {
        const r = await this._ws("ai_plugin/core/ollama/models");
        this._coreModels = r.installed || [];
        this._toast(
          r.reachable === false
            ? this._t("Ollama aktuell nicht erreichbar — Fallback aktiv.", "Ollama unreachable — fallback active.")
            : this._t(`${this._coreModels.length} Modelle aus Ollama geladen.`, `Loaded ${this._coreModels.length} models from Ollama.`),
          r.reachable === false
        );
        this._renderMain();
      } catch (err) {
        this._toast(err.message || String(err), true);
      }
    }

    // ── AI Core Memory CRUD ──────────────────────────────────────────────
    else if (act === "cm-refresh") {
      this._coreMemData = null;
      this._coreMemError = null;
      this._renderCoreMemListOnly();
      await this._loadCoreMemory(true);
    } else if (act === "cm-buf-tog") {
      try {
        await this._ws("ai_plugin/core/memory/buffer/toggle", { msg_id: +t.dataset.id });
        await this._loadCoreMemory(true);
      } catch (err) {
        this._toast(err.message || String(err), true);
      }
    } else if (act === "cm-buf-del") {
      const ok = await this._confirm(
        this._t("Nachricht löschen?", "Delete message?"),
        this._t(`Buffer-Eintrag #${t.dataset.id} dauerhaft aus SQLite entfernen?`, `Permanently delete buffer entry #${t.dataset.id} from SQLite?`),
        this._t("Löschen", "Delete"),
        true
      );
      if (!ok) return;
      try {
        await this._ws("ai_plugin/core/memory/buffer/delete", { msg_id: +t.dataset.id });
        this._toast(this._t("Nachricht gelöscht.", "Message deleted."));
        await this._loadCoreMemory(true);
      } catch (err) {
        this._toast(err.message || String(err), true);
      }
    } else if (act === "cm-diary-del") {
      const ok = await this._confirm(
        this._t("Tagebucheintrag löschen?", "Delete diary entry?"),
        this._t("Eintrag dauerhaft aus ChromaDB entfernen?", "Permanently remove this entry from ChromaDB?"),
        this._t("Löschen", "Delete"),
        true
      );
      if (!ok) return;
      try {
        await this._ws("ai_plugin/core/memory/diary/delete", { doc_id: t.dataset.id });
        this._toast(this._t("Tagebucheintrag gelöscht.", "Diary entry deleted."));
        await this._loadCoreMemory(true);
      } catch (err) {
        this._toast(err.message || String(err), true);
      }
    } else if (act === "cm-g-add") {
      const subject = (this.shadowRoot.getElementById("cm-g-subj")?.value || "").trim();
      const relationship = (this.shadowRoot.getElementById("cm-g-rel")?.value || "").trim();
      const object = (this.shadowRoot.getElementById("cm-g-obj")?.value || "").trim();
      if (!subject || !relationship || !object) {
        this._toast(this._t("Bitte Subjekt, Beziehung und Objekt ausfüllen.", "Please fill in subject, relationship, and object."), true);
        return;
      }
      try {
        await this._ws("ai_plugin/core/memory/graph/add", { subject, relationship, object });
        this.shadowRoot.getElementById("cm-g-subj").value = "";
        this.shadowRoot.getElementById("cm-g-rel").value = "";
        this.shadowRoot.getElementById("cm-g-obj").value = "";
        this._toast(this._t("Graph-Fakt gespeichert.", "Graph fact saved."));
        await this._loadCoreMemory(true);
      } catch (err) {
        this._toast(err.message || String(err), true);
      }
    } else if (act === "cm-g-del") {
      const { subj, rel, obj } = t.dataset;
      const ok = await this._confirm(
        this._t("Graph-Fakt löschen?", "Delete graph fact?"),
        this._t(`"${subj} —[${rel}]→ ${obj}" wirklich entfernen?`, `Remove "${subj} —[${rel}]→ ${obj}"?`),
        this._t("Löschen", "Delete"),
        true
      );
      if (!ok) return;
      try {
        await this._ws("ai_plugin/core/memory/graph/delete", { subject: subj, relationship: rel, object: obj });
        this._toast(this._t("Graph-Fakt gelöscht.", "Graph fact deleted."));
        await this._loadCoreMemory(true);
      } catch (err) {
        this._toast(err.message || String(err), true);
      }
    }

    // ── Voice, Plugin Memory & MCP Actions ───────────────────────────────
    else if (act === "enroll") {
      this._enrollFor = t.dataset.p;
      this._renderMain();
    } else if (act === "enrollcancel") {
      this._enrollFor = null;
      this._renderMain();
    } else if (act === "enrollgo") {
      const sat = this.shadowRoot.querySelector('[data-act="enrollsat"]');
      try {
        const r = await this._ws("ai_plugin/voice/enroll", { person: t.dataset.p, satellite: sat.value });
        this._toast(
          r.mode === "started"
            ? this._t(`${r.satellite} fragt jetzt — antworte normal.`, `${r.satellite} is asking now — answer in your normal voice.`)
            : this._t(`Sage das Wake-Word an ${r.satellite}.`, `Say the wake word at ${r.satellite} to start.`)
        );
        this._enrollFor = null;
      } catch (err) {
        this._toast(err.message || String(err), true);
      }
      this._loadTabData();
    } else if (act === "voicedel") {
      const ok = await this._confirm(
        this._t("Stimme löschen?", "Delete voice?"),
        this._t(`Gespeicherte Stimm-Fingerabdrücke von ${t.dataset.n} löschen?`, `Delete stored voiceprints of ${t.dataset.n}?`),
        this._t("Löschen", "Delete"),
        true
      );
      if (!ok) return;
      await this._ws("ai_plugin/voice/delete", { person: t.dataset.p });
      this._toast(this._t("Stimme gelöscht.", "Voice deleted."));
      this._loadTabData();
    } else if (act === "forget") {
      const ok = await this._confirm(
        this._t("Fakt vergessen?", "Forget fact?"),
        this._t(`"${t.dataset.fact}" aus dem Plugin-Gedächtnis löschen?`, `Forget "${t.dataset.fact}"?`),
        this._t("Vergessen", "Forget"),
        true
      );
      if (!ok) return;
      const r = await this._ws("ai_plugin/memory/forget", { key: t.dataset.key, index: +t.dataset.i, fact: t.dataset.fact });
      this._toast(
        r.deleted
          ? this._t("Gelöscht.", "Forgotten.")
          : this._t("Wurde zwischenzeitlich geändert — neu geladen.", "Changed meanwhile — reloaded."),
        !r.deleted
      );
      this._loadTabData();
    } else if (act === "factedit") {
      this._factEdit = { key: t.dataset.key, i: +t.dataset.i };
      this._renderMain();
      this.shadowRoot.getElementById("factedit")?.focus();
    } else if (act === "factcancel") {
      this._factEdit = null;
      this._renderMain();
    } else if (act === "factsave") {
      const ta = this.shadowRoot.getElementById("factedit");
      const r = await this._ws("ai_plugin/memory/edit", { key: t.dataset.key, index: +t.dataset.i, fact: t.dataset.fact, new: ta ? ta.value : "" });
      this._toast(
        r.saved
          ? this._t("Gespeichert.", "Saved.")
          : this._t("Nicht gespeichert (leer, doppelt oder geändert).", "Not saved (empty, duplicate, or changed)."),
        !r.saved
      );
      if (r.saved) this._factEdit = null;
      this._loadTabData();
    } else if (act === "factadd") {
      const owner = this.shadowRoot.getElementById("factowner");
      const input = this.shadowRoot.getElementById("factnew");
      if (!input || !input.value.trim()) return;
      const r = await this._ws("ai_plugin/memory/edit", { key: owner.value, new: input.value });
      this._toast(
        r.saved
          ? this._t("Hinzugefügt.", "Added.")
          : this._t("Nicht hinzugefügt (leer oder schon vorhanden).", "Not added (empty or already saved)."),
        !r.saved
      );
      this._loadTabData();
    } else if (act === "diaryedit") {
      this._diaryEdit = t.dataset.id;
      this._renderMain();
      this.shadowRoot.getElementById("diaryedit")?.focus();
    } else if (act === "diarycancel") {
      this._diaryEdit = null;
      this._renderMain();
    } else if (act === "diarysave") {
      const ta = this.shadowRoot.getElementById("diaryedit");
      const r = await this._ws("ai_plugin/diary/edit", { note: t.dataset.id, text: ta ? ta.value : "", expected: t.dataset.text });
      this._toast(r.saved ? this._t("Gespeichert.", "Saved.") : this._t("Nicht gespeichert.", "Not saved."), !r.saved);
      if (r.saved) this._diaryEdit = null;
      this._loadTabData();
    } else if (act === "diarydel") {
      const ok = await this._confirm(
        this._t("Tagebuchnotiz löschen?", "Delete diary note?"),
        this._t("Diese Plugin-Tagebuchnotiz entfernen?", "Remove this plugin diary note?"),
        this._t("Löschen", "Delete"),
        true
      );
      if (!ok) return;
      await this._ws("ai_plugin/diary/delete", { note: t.dataset.id });
      this._loadTabData();
    } else if (act === "jobdel") {
      const ok = await this._confirm(
        this._t("Eintrag abbrechen?", "Cancel scheduled item?"),
        this._t("Diesen geplanten Alarm/Timer abbrechen?", "Cancel this scheduled alarm or reminder?"),
        this._t("Abbrechen", "Cancel"),
        true
      );
      if (!ok) return;
      await this._ws("ai_plugin/schedule/cancel", { job: t.dataset.id });
      this._loadTabData();
    } else if (act === "mcprm") {
      this._mcpEdit.splice(+t.dataset.pos, 1);
      this._mcpEdit._dirty = true;
      this._renderMain();
      this._renderNav();
    } else if (act === "mcpadd") {
      this._mcpEdit.push(
        t.dataset.t === "stdio"
          ? { index: null, transport: "stdio", command: "", args: [], env: [], _dirty: true }
          : { index: null, transport: "http", url: "", token_set: false, _dirty: true }
      );
      this._renderMain();
      this._renderNav();
    } else if (act === "presetadd") {
      const val = this.shadowRoot.getElementById("presetval");
      await this._addPreset(this._presetPick, val ? val.value : "");
    } else if (act === "envadd") {
      const s = this._mcpEdit[+t.dataset.pos];
      s.env = s.env || [];
      s.env.push({ name: "", value: "", is_set: false });
      s._dirty = true;
      this._renderMain();
    } else if (act === "envrm") {
      const s = this._mcpEdit[+t.dataset.pos];
      s.env.splice(+t.dataset.j, 1);
      s._dirty = true;
      this._renderMain();
      this._renderNav();
    }
  }

  async _addPreset(key, value) {
    try {
      const server = await this._ws("ai_plugin/mcp/preset", value ? { key, value } : { key });
      server._dirty = true;
      this._mcpEdit.push(server);
      this._presetPick = null;
    } catch (err) {
      this._toast(err.message || String(err), true);
    }
    this._renderMain();
    this._renderNav();
  }

  _mcpDirty() {
    if (!this._mcpEdit || !this._mcp) return false;
    if (this._mcpEdit._dirty || this._mcpEdit.length !== this._mcp.servers.length) return true;
    return this._mcpEdit.some((s) => s._dirty);
  }

  async _scanModels() {
    const base = this._value("provider", "base_url");
    const key = this._edits.provider && this._edits.provider.api_key;
    try {
      const r = await this._ws("ai_plugin/models", key ? { base_url: base, api_key: key } : { base_url: base });
      this._models = r.models;
      this._modelsError = r.error || (r.models.length ? null : this._t("Server listet keine Modelle.", "The server lists no models."));
    } catch (err) {
      this._modelsError = err.message || String(err);
    }
    this._renderMain();
  }

  async _saveAll() {
    this._busy = true;
    this._renderSaveBar();
    let ok = true;
    const order = [
      "provider",
      "llm_settings",
      "vision_audio",
      "system_fallback",
      "web_search",
      "memory",
      "tools",
      "admin_mcp",
      "voice",
      "ai_core",
    ];
    const sections = Object.keys(this._edits).sort((a, b) => order.indexOf(a) - order.indexOf(b));
    for (const sid of sections) {
      const values = { ...this._settings[sid].values, ...this._edits[sid] };
      for (const f of this._settings[sid].fields) {
        if (f.secret && !(f.name in this._edits[sid])) delete values[f.name];
      }
      try {
        const r = await this._ws("ai_plugin/settings/save", {
          section: sid,
          values,
          language: this._hass.language,
        });
        if (r.saved) {
          delete this._edits[sid];
          delete this._errors[sid];
        } else {
          ok = false;
          this._errors[sid] = r.errors;
          const first = Object.entries(r.errors)[0];
          this._toast(
            `${this._settings[sid].title || sid}: ${first ? `${this._fieldLabel(sid, first[0])} — ${first[1]}` : this._t("nicht gespeichert", "not saved")}`,
            true
          );
        }
      } catch (err) {
        ok = false;
        this._toast(err.message || String(err), true);
      }
    }

    if (this._mcpDirty()) {
      const servers = this._mcpEdit.map((s) => {
        const out = { index: s.index, transport: s.transport };
        if (s.transport === "stdio") {
          out.command = s.command;
          out.args = s.args || [];
          out.env = (s.env || []).map((e) => {
            const v = { name: e.name };
            if (e.value) v.value = e.value;
            if (e.from) v.from = e.from;
            return v;
          });
        } else {
          out.url = s.url;
          if (s.token) out.token = s.token;
        }
        return out;
      });
      try {
        const r = await this._ws("ai_plugin/mcp/save", { servers });
        if (r.saved) {
          this._mcpErrors = null;
          this._mcpEdit = null;
        } else {
          ok = false;
          this._mcpErrors = r.errors;
          this._toast(this._t("MCP-Server nicht gespeichert.", "MCP servers not saved."), true);
        }
      } catch (err) {
        ok = false;
        this._toast(err.message || String(err), true);
      }
    }

    this._busy = false;
    if (ok) this._toast(this._t("Gespeichert — Integration wird neu geladen…", "Saved — reloading integration…"));
    setTimeout(async () => {
      await this._loadAll();
    }, 1800);
    this._render();
  }

  _toast(text, bad = false) {
    const el = this.shadowRoot.getElementById("toast");
    el.innerHTML = `<div class="toast ${bad ? "bad" : ""}">${esc(text)}</div>`;
    clearTimeout(this._toastT);
    this._toastT = setTimeout(() => (el.innerHTML = ""), bad ? 6000 : 3500);
  }
}

Object.assign(
  AIStudioPanel.prototype,
  formMethods,
  tabMethods,
  aicoreMethods,
  agentMethods
);

if (!customElements.get("ai-studio-panel")) {
  customElements.define("ai-studio-panel", AIStudioPanel);
}