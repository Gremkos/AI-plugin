/*
 * AI Studio — AI Core Bridge Views (Quick Card, Config, Archiver Prompt, Security, Logs, Prompt Inspector)
 */

import { esc, fmtBytes, fmtDur, PROMPT_PLACEHOLDERS, copyText } from "./utils.js";

export const aicoreMethods = {
  _renderCoreQuickCard() {
    const cs = this._coreStatus;
    if (!this._coreEnabled()) {
      return `<div class="card">
        <h2>AI Core Bridge</h2>
        <div class="sub">${this._t(
          "Kein externer AI-Core-Server verbunden. Du kannst jederzeit einen eigenen Endpunkt im Tab „AI Core“ anbinden.",
          "No external AI Core server connected. You can link any compatible endpoint in the 'AI Core' tab at any time."
        )}</div>
        <button class="btn sm" data-tab="aicore">${this._t("AI Core einrichten", "Set up AI Core")}</button>
      </div>`;
    }

    if (!cs || !cs.online) {
      return `<div class="card">
        <h2>${this._t("AI Core · Offline / Schläft", "AI Core · Offline / Sleeping")}</h2>
        <div class="notice amber" style="margin-bottom:12px;">${esc(cs?.error || this._t("AI Core ist aktuell nicht erreichbar.", "AI Core is currently unreachable."))}</div>
        <dl class="kv" style="margin-bottom:12px;">
          <dt>${this._t("Endpunkt", "Endpoint")}</dt><dd>${esc((cs?.url || "") + (cs?.api_prefix || ""))}</dd>
        </dl>
        <div class="row wrap">
          ${cs?.wol_mac ? `<button class="btn mag sm" data-act="core-wol">${this._t("PC aufwecken (Wake-on-LAN)", "Wake host (Wake-on-LAN)")}</button>` : ""}
          <button class="btn ghost sm" data-act="recheck">${this._t("Erneut prüfen", "Check again")}</button>
          <button class="btn ghost sm" data-tab="aicore">${this._t("Einstellungen", "Settings")}</button>
        </div>
      </div>`;
    }

    const d = cs.data || {};
    const ol = d.ollama || {};
    const olRestarting = Boolean(ol.restarting);
    const mem = d.memory || {};
    const act = d.activity || {};
    const inf = d.last_inference || {};
    const qwen = d.qwen_tts || {};
    const loaded = ol.loaded_models || [];

    const countdownText =
      act.pending_messages > 0 && act.archive_countdown_seconds != null
        ? this._t(
            `${act.pending_messages} offen · Tagebuch in ${fmtDur(act.archive_countdown_seconds)}`,
            `${act.pending_messages} pending · archive in ${fmtDur(act.archive_countdown_seconds)}`
          )
        : this._t(
            `${act.idle_minutes || 0} min inaktiv · Buffer sauber`,
            `${act.idle_minutes || 0} min idle · buffer clean`
          );

    return `<div class="card">
      <h2>AI Core · Live</h2>
      <div class="linkhead">
        <span class="dot ${olRestarting || d.worker?.status === "busy" ? "warn" : "ok"}"></span>
        <b>${esc(
          olRestarting
            ? this._t("Ollama startet neu…", "Ollama restarting…")
            : d.worker?.status === "busy"
              ? d.worker.task || this._t("Arbeitet", "Busy")
              : this._t("Bereit", "Ready")
        )}</b>
        <span class="small">Uptime ${fmtDur(d.uptime_seconds)}</span>
        <div class="hspace"></div>
        <button class="btn sm" data-act="core-load" ${olRestarting ? "disabled" : ""}>${this._t("VRAM Laden", "Load VRAM")}</button>
        <button class="btn ghost sm" data-act="core-unload" ${olRestarting ? "disabled" : ""}>${this._t("Entladen", "Unload")}</button>
      </div>

      <dl class="kv" style="margin:8px 0 12px;">
        <dt>Ollama VRAM</dt>
        <dd>${
          olRestarting
            ? this._t("Startet über NSSM neu…", "Restarting via NSSM…")
            : ol.reachable
              ? loaded.length
                ? `${fmtBytes(ol.vram_used_bytes)} (${loaded.map((m) => m.name).join(", ")})`
                : this._t("Kalt (0 MB VRAM)", "Cold (0 MB VRAM)")
              : "Ollama offline"
        }</dd>
        <dt>${this._t("Gedächtnis", "Memory")}</dt>
        <dd>${mem.diary_entries || 0} ${this._t("Tagebücher", "diary")} · ${mem.graph_facts || 0} ${this._t("Graph-Fakten", "graph facts")} · ${mem.buffer_total || 0} Buffer</dd>
        <dt>${this._t("Nachtwächter", "Archiver")}</dt><dd>${esc(countdownText)}</dd>
        <dt>${this._t("Letzte Inferenz", "Last inference")}</dt>
        <dd>${
          inf.total_s != null
            ? `${inf.total_s}s (TTFT ${inf.ttft_s}s · ${esc(inf.speaker || "?")}${
                inf.tools_total > 0
                  ? ` · ${inf.tools_active}/${inf.tools_total} Tools (-${inf.tool_tokens_saved || 0} Tok)`
                  : ""
              })`
            : this._t("noch keine", "none yet")
        }</dd>
        <dt>${this._t("TTS-Proxy", "TTS Proxy")}</dt>
        <dd>${qwen.enabled ? (qwen.reachable === false ? this._t("Aktiv (Port nicht erreichbar!)", "Active (port unreachable!)") : this._t("Aktiv", "Active")) : this._t("Deaktiviert", "Disabled")}</dd>
      </dl>

      <div class="act-grid">
        <button class="act-tile" data-act="core-action" data-action="archive-now">
          <strong>${this._t("Tagebuch jetzt schreiben", "Archive diary now")}</strong>
          <span>${this._t("Offene Nachrichten sofort auswerten", "Process pending messages immediately")}</span>
        </button>
        <button class="act-tile" data-act="core-action" data-action="push-ha">
          <strong>${this._t("HA-Sensoren syncen", "Sync HA sensors")}</strong>
          <span>${this._t("Stats & Buffer an HA pushen", "Push stats & buffer to HA")}</span>
        </button>
        <button class="act-tile" data-act="core-action" data-action="wake">
          <strong>${this._t("Wake / Bereit", "Wake / Ready")}</strong>
          <span>${this._t("Idle-Timer zurücksetzen", "Reset idle timer")}</span>
        </button>
        <button class="act-tile danger" data-act="core-sleep">
          <strong>${this._t("AI Core schlafen legen", "Put AI Core to sleep")}</strong>
          <span>${this._t("Archiviert & startet", "Archives & triggers")} ${esc(d.security?.sleep_mode || "shutdown")}</span>
        </button>
      </div>
    </div>`;
  },

  // ── VIEW 2: AI CORE ────────────────────────────────────────────────────

  _viewAICore() {
    const connCard = this._sectionCard("ai_core", {
      title: this._t("AI Core Endpunkt-Verbindung (Home Assistant -> Backend)", "AI Core Endpoint Connection (Home Assistant -> Backend)"),
      sub: this._t(
        "Frei wählbarer Endpunkt für AI Core oder kompatible Server. Der Admin-API-Key bleibt ausschließlich serverseitig in Home Assistant.",
        "Configurable endpoint for AI Core or compatible backends. The Admin API Key stays strictly server-side in Home Assistant."
      ),
      wide: true,
      after: `
        <div class="row wrap" style="margin-top:12px;">
          <button class="btn ghost sm" data-act="core-test">${this._t("Verbindung testen", "Test connection")}</button>
          ${this._coreStatus?.wol_mac ? `<button class="btn mag sm" data-act="core-wol">${this._t("Wake-on-LAN senden", "Send Wake-on-LAN")}</button>` : ""}
          ${this._coreTestResult ? `<span class="chip ${this._coreTestResult.ok ? "g" : "r"}">${esc(this._coreTestResult.msg)}</span>` : ""}
        </div>`,
    });

    if (!this._coreEnabled()) {
      return `<div class="cols">${connCard}
        <div class="card wide">
          <h2>${this._t("AI Core ist deaktiviert", "AI Core is disabled")}</h2>
          <div class="sub">${this._t(
            "Aktiviere oben „AI Core Verbindung aktivieren“, trage URL, Admin-API-Präfix (Standard /api/admin/v1) und deinen ADMIN_API_KEY ein und klicke unten auf Speichern.",
            "Enable 'Enable AI Core connection' above, enter your URL, Admin API prefix (default /api/admin/v1) and ADMIN_API_KEY, then click Save below."
          )}</div>
        </div>
      </div>`;
    }

    if (!this._coreStatus?.online) {
      return `<div class="cols">${connCard}
        <div class="card wide">
          <h2>${this._t("AI Core aktuell offline", "AI Core currently offline")}</h2>
          <div class="notice amber">${esc(this._coreStatus?.error || this._t("Server nicht erreichbar.", "Server unreachable."))}</div>
        </div>
      </div>`;
    }

    const subnav = `
      <div class="subtabs">
        <button class="subtab ${this._coreSub === "config" ? "on" : ""}" data-coresub="config">${this._t("Konfiguration", "Configuration")}</button>
        <button class="subtab ${this._coreSub === "prompt" ? "on" : ""}" data-coresub="prompt">${this._t("Archivar-Prompt", "Archiver Prompt")}</button>
        <button class="subtab ${this._coreSub === "security" ? "on" : ""}" data-coresub="security">${this._t("Secrets & API-Schutz", "Secrets & Security")}</button>
        <button class="subtab ${this._coreSub === "logs" ? "on" : ""}" data-coresub="logs">${this._t("Live-Logs", "Live Logs")}</button>
        <button class="subtab ${this._coreSub === "inspector" ? "on" : ""}" data-coresub="inspector">${this._t("Prompt-Inspektor", "Prompt Inspector")}</button>
      </div>`;

    let body = `<div class="loading">${this._t("Lade AI Core Daten…", "Loading AI Core data…")}</div>`;
    if (this._coreSub === "config") body = this._viewAICoreConfig();
    else if (this._coreSub === "prompt") body = this._viewAICorePrompt();
    else if (this._coreSub === "security") body = this._viewAICoreSecurity();
    else if (this._coreSub === "logs") body = this._viewAICoreLogs();
    else if (this._coreSub === "inspector") body = this._viewAICoreInspector();

    return `<div class="cols">${connCard}</div>${subnav}${body}`;
  },

  _renderOllamaEngineCard() {
    const eng = this._coreEngine;
    const err = this._coreEngineError;
    const restarting = Boolean(
      eng?.restarting || this._coreStatus?.data?.ollama?.restarting
    );

    if (err && !eng) {
      return `<div class="card wide">
        <div class="row wrap" style="justify-content:space-between; margin-bottom:8px;">
          <h2 style="margin:0; flex:1;">${this._t("Ollama KI-Engine (Windows-Dienst)", "Ollama AI Engine (Windows Service)")}</h2>
          <button type="button" class="btn ghost sm" data-act="core-engine-refresh">${this._t("Aktualisieren", "Refresh")}</button>
        </div>
        <div class="notice amber">${esc(err)}</div>
        <div class="small" style="margin-top:8px;">${this._t(
          "Hinweis: Prüfe, ob auf AI Core die Endpunkte GET/PATCH /api/admin/v1/ollama/engine und POST /api/admin/v1/ollama/restart aktiv sind.",
          "Note: Verify that GET/PATCH /api/admin/v1/ollama/engine and POST /api/admin/v1/ollama/restart are active on AI Core."
        )}</div>
      </div>`;
    }

    if (!eng) {
      return `<div class="card wide">
        <div class="row wrap" style="justify-content:space-between;">
          <h2 style="margin:0; flex:1;">${this._t("Ollama KI-Engine (Windows-Dienst)", "Ollama AI Engine (Windows Service)")}</h2>
          <button type="button" class="btn ghost sm" data-act="core-engine-refresh">${this._t("Aktualisieren", "Refresh")}</button>
        </div>
        <div class="small" style="margin-top:8px;">${this._t("Lade Engine-Parameter von OllamaService…", "Loading OllamaService engine parameters…")}</div>
      </div>`;
    }

    const serviceName = eng.service_name || "OllamaService";
    const serviceStatus = String(eng.service_status || "unknown");
    const statusUpper = serviceStatus.toUpperCase();
    const canEdit = Boolean(eng.supported) && serviceStatus !== "not_installed";
    const disInputs = !canEdit || restarting || this._coreEngineBusy ? "disabled" : "";
    const disRefresh = this._coreEngineBusy ? "disabled" : "";

    const statusChipCls = restarting
      ? "a"
      : statusUpper === "SERVICE_RUNNING"
        ? "g"
        : statusUpper === "NOT_INSTALLED" || statusUpper === "SERVICE_STOPPED"
          ? "r"
          : "a";
    const statusChipText = restarting
      ? this._t("Startet neu…", "Restarting…")
      : serviceStatus;

    const fa = eng.flash_attention !== false;
    const kv = ["f16", "q8_0", "q4_0"].includes(eng.kv_cache_type)
      ? eng.kv_cache_type
      : "f16";

    const parPresets = [
      [1, this._t("1 (Standard – minimaler VRAM)", "1 (Default – minimal VRAM)")],
      [2, this._t("2 (Zwei parallele Anfragen)", "2 (Two parallel requests)")],
      [3, this._t("3 (Drei parallele Anfragen)", "3 (Three parallel requests)")],
      [4, this._t("4 (Hoher Durchsatz – mehr VRAM)", "4 (High throughput – more VRAM)")],
      [5, this._t("5 (5 parallele Anfragen)", "5 (5 parallel requests)")],
      [6, this._t("6 (6 parallele Anfragen)", "6 (6 parallel requests)")],
      [7, this._t("7 (7 parallele Anfragen)", "7 (7 parallel requests)")],
      [8, this._t("8 (Maximum – sehr hoher VRAM)", "8 (Maximum – very high VRAM)")],
    ];
    const par = Number(eng.num_parallel ?? 1) || 1;
    if (!parPresets.some(([v]) => v === par)) {
      parPresets.unshift([par, `${par} (${this._t("Benutzerdefiniert", "Custom")})`]);
    }
    const parOpts = parPresets
      .map(
        ([v, label]) =>
          `<option value="${v}" ${v === par ? "selected" : ""}>${esc(label)}</option>`
      )
      .join("");

    const maxMPresets = [
      [1, this._t("1 (Nur Hauptmodell – spart VRAM)", "1 (Primary model only – saves VRAM)")],
      [2, this._t("2 (Hauptmodell + Embedding)", "2 (Primary model + embedding)")],
      [3, this._t("3 (Bis zu 3 Modelle gleichzeitig)", "3 (Up to 3 models loaded)")],
      [4, this._t("4 (Maximum – bis zu 4 Modelle)", "4 (Maximum – up to 4 models)")],
    ];
    const maxM = Number(eng.max_loaded_models ?? 2) || 2;
    if (!maxMPresets.some(([v]) => v === maxM)) {
      maxMPresets.unshift([maxM, `${maxM} (${this._t("Benutzerdefiniert", "Custom")})`]);
    }
    const maxMOpts = maxMPresets
      .map(
        ([v, label]) =>
          `<option value="${v}" ${v === maxM ? "selected" : ""}>${esc(label)}</option>`
      )
      .join("");

    const preservedKeys = Object.keys(eng.preserved_env || {});
    const chipTitle = eng.nssm_path ? `${serviceName} · ${eng.nssm_path}` : serviceName;

    return `<div class="card wide">
      <div class="row wrap" style="justify-content:space-between; margin-bottom:10px;">
        <h2 style="margin:0; flex:1;">${this._t("Ollama KI-Engine (Windows-Dienst)", "Ollama AI Engine (Windows Service)")}</h2>
        <span class="chip ${statusChipCls}" title="${esc(chipTitle)}">● ${esc(serviceName)} · ${esc(statusChipText)}</span>
        <button type="button" class="btn ghost sm" data-act="core-engine-refresh" ${disRefresh}>${this._t("Aktualisieren", "Refresh")}</button>
      </div>

      ${eng.error ? `<div class="notice amber" style="margin-bottom:12px;">${esc(eng.error)}</div>` : ""}
      ${
        restarting
          ? `<div class="notice cyan" style="margin-bottom:12px;">${this._t(
              "OllamaService wird im Hintergrund neu gestartet. AI Core bleibt erreichbar — Status wird automatisch geprüft.",
              "OllamaService is restarting in the background. AI Core remains online — polling status automatically."
            )}</div>`
          : this._coreEngineRestartRequired
            ? `<div class="notice amber" style="margin-bottom:12px;">${this._t(
                "Engine-Parameter wurden gespeichert, sind aber noch nicht aktiv. Starte OllamaService neu, um sie zu übernehmen.",
                "Engine parameters were saved, but are not active yet. Restart OllamaService to apply them."
              )}</div>`
            : ""
      }

      <div class="form-grid">
        <div class="fg full">
          <div class="trow">
            <div>
              <div class="tt">${this._t("Flash Attention", "Flash Attention")} <span class="mono" style="opacity:.75; font-size:.92em;">(OLLAMA_FLASH_ATTENTION)</span></div>
              <div class="td">${this._t(
                "Beschleunigt lange Kontexte & reduziert den VRAM-Verbrauch des KV-Caches",
                "Accelerates long contexts & reduces KV cache VRAM usage"
              )}</div>
            </div>
            <label class="switch"><input id="ce-flash_attention" type="checkbox" ${fa ? "checked" : ""} ${disInputs}><i></i></label>
          </div>
        </div>

        <div class="fg">
          <label><span>${this._t("KV-Cache Quantisierung", "KV Cache Quantization")} <span class="mono" style="opacity:.75;">(OLLAMA_KV_CACHE_TYPE)</span></span></label>
          <select id="ce-kv_cache_type" class="mono" ${disInputs}>
            <option value="f16" ${kv === "f16" ? "selected" : ""}>f16 (${this._t("Standard – höchste Präzision", "Default – highest precision")})</option>
            <option value="q8_0" ${kv === "q8_0" ? "selected" : ""}>q8_0 (${this._t("Halber KV-VRAM – minimaler Qualitätsverlust", "Half KV VRAM – minimal quality loss")})</option>
            <option value="q4_0" ${kv === "q4_0" ? "selected" : ""}>q4_0 (${this._t("Minimaler KV-VRAM – spürbare Kompression", "Minimal KV VRAM – heavy compression")})</option>
          </select>
        </div>

        <div class="fg">
          <label><span>${this._t("Parallele Slots", "Parallel Slots")} <span class="mono" style="opacity:.75;">(OLLAMA_NUM_PARALLEL)</span></span></label>
          <select id="ce-num_parallel" class="mono" ${disInputs}>${parOpts}</select>
        </div>

        <div class="fg">
          <label><span>${this._t("Max. geladene Modelle", "Max Loaded Models")} <span class="mono" style="opacity:.75;">(OLLAMA_MAX_LOADED_MODELS)</span></span></label>
          <select id="ce-max_loaded_models" class="mono" ${disInputs}>${maxMOpts}</select>
        </div>

        <div class="fg" style="justify-content:flex-end;">
          <div class="small" style="padding-bottom:6px; line-height:1.45;">${this._t(
            "Wird in OllamaService gespeichert. Änderungen greifen nach einem Ollama-Neustart (AI Core läuft dabei unterbrechungsfrei weiter).",
            "Saved to OllamaService. Changes apply after an Ollama restart (AI Core keeps running uninterrupted)."
          )}</div>
        </div>
      </div>

      ${
        preservedKeys.length
          ? `<div class="small" style="margin-top:10px;">${this._t("Beibehaltene Env-Keys:", "Preserved env keys:")} <span class="mono">${esc(preservedKeys.join(", "))}</span></div>`
          : ""
      }

      <div class="row wrap" style="justify-content:flex-end; margin-top:14px;">
        <button type="button" class="btn danger sm" data-act="core-ollama-restart" ${disInputs}>${this._t("Ollama neu starten", "Restart Ollama")}</button>
        <button type="button" class="btn ghost sm" data-act="core-engine-save" ${disInputs}>${this._t("Nur speichern", "Save only")}</button>
        <button type="button" class="btn mag sm" data-act="core-engine-save" data-restart="1" ${disInputs}>${this._t("Speichern & Neustart", "Save & Restart")}</button>
      </div>
    </div>`;
  },

  _viewAICoreConfig() {
    const c = this._coreConfig;
    if (!c) return `<div class="loading">${this._t("Lade Konfiguration…", "Loading configuration…")}</div>`;
    const loadedSet = new Set(
      (this._coreStatus?.data?.ollama?.loaded_models || []).map((m) => m.name)
    );
    const modelList = (this._coreModels || []).filter(
      (m) => m?.name && !m.name.toLowerCase().includes("embed")
    );
    if (c.model_name && !modelList.some((m) => m.name === c.model_name)) {
      modelList.unshift({ name: c.model_name });
    }
    const modelOpts = modelList
      .map((m) => {
        const meta = [
          m.parameter_size,
          m.quantization,
          m.size_bytes > 0 ? fmtBytes(m.size_bytes) : "",
          loadedSet.has(m.name) ? "VRAM" : "",
        ].filter(Boolean);
        const label = meta.length ? `${m.name} (${meta.join(" · ")})` : m.name;
        return `<option value="${esc(m.name)}" ${m.name === c.model_name ? "selected" : ""}>${esc(label)}</option>`;
      })
      .join("");

    const ctxPresets = [
      [4096, this._t("4k (4.096 Tokens)", "4k (4,096 tokens)")],
      [8192, this._t("8k (8.192 Tokens)", "8k (8,192 tokens)")],
      [16384, this._t("16k (16.384 Tokens)", "16k (16,384 tokens)")],
      [24576, this._t("24k (24.576 Tokens)", "24k (24,576 tokens)")],
      [32768, this._t("32k (32.768 Tokens)", "32k (32,768 tokens)")],
      [49152, this._t("48k (49.152 Tokens)", "48k (49,152 tokens)")],
      [65536, this._t("64k (65.536 Tokens)", "64k (65,536 tokens)")],
      [131072, this._t("128k (131.072 Tokens)", "128k (131,072 tokens)")],
      [262144, this._t("256k (262.144 Tokens)", "256k (262,144 tokens)")],
    ];
    const curCtx = Number(c.ollama_num_ctx) || 16384;
    if (!ctxPresets.some(([v]) => v === curCtx)) {
      ctxPresets.push([
        curCtx,
        this._t(`${curCtx} Tokens (Benutzerdefiniert)`, `${curCtx} tokens (Custom)`),
      ]);
      ctxPresets.sort((a, b) => a[0] - b[0]);
    }
    const ctxOpts = ctxPresets
      .map(
        ([v, label]) =>
          `<option value="${v}" ${v === curCtx ? "selected" : ""}>${esc(label)}</option>`
      )
      .join("");

    const keepAlivePresets = [
      ["-1", this._t("-1 (Dauerhaft im VRAM)", "-1 (Keep forever in VRAM)")],
      ["0", this._t("0 (Sofort nach Antwort entladen)", "0 (Unload immediately after reply)")],
      ["5m", this._t("5m (5 Minuten halten)", "5m (Keep for 5 minutes)")],
      ["10m", this._t("10m (10 Minuten halten)", "10m (Keep for 10 minutes)")],
      ["15m", this._t("15m (15 Minuten halten)", "15m (Keep for 15 minutes)")],
      ["30m", this._t("30m (30 Minuten halten)", "30m (Keep for 30 minutes)")],
      ["1h", this._t("1h (1 Stunde halten)", "1h (Keep for 1 hour)")],
      ["2h", this._t("2h (2 Stunden halten)", "2h (Keep for 2 hours)")],
    ];
    const curKeepAlive =
      c.ollama_keep_alive != null && String(c.ollama_keep_alive).trim() !== ""
        ? String(c.ollama_keep_alive).trim()
        : "-1";
    if (!keepAlivePresets.some(([v]) => v === curKeepAlive)) {
      keepAlivePresets.unshift([
        curKeepAlive,
        `${curKeepAlive} (${this._t("Benutzerdefiniert", "Custom")})`,
      ]);
    }
    const keepAliveOpts = keepAlivePresets
      .map(
        ([v, label]) =>
          `<option value="${esc(v)}" ${v === curKeepAlive ? "selected" : ""}>${esc(label)}</option>`
      )
      .join("");

    const toolGroupsText = (c.tool_groups || [])
      .map((g) => {
        if (typeof g === "string") return g;
        const prefix = g.enabled === false ? "!" : "";
        const pats = (g.patterns || []).join(", ");
        const kws = (g.keywords || []).length ? ` = ${g.keywords.join(", ")}` : "";
        return `${prefix}${g.name || "group"}: ${pats}${kws}`;
      })
      .join("\n");

    return `
      ${this._coreRestartFields.length ? `<div class="notice amber">${this._t("Gespeichert! Diese Felder werden erst nach Neustart des AI Core aktiv:", "Saved! These fields require an AI Core restart:")} <b>${esc(this._coreRestartFields.join(", "))}</b></div>` : ""}
      <div class="cols" id="core-cfg-form">
        <div class="card">
          <h2>${this._t("Ollama & Modelle", "Ollama & Models")}</h2>
          <div class="form-grid">
            <div class="fg full"><label>Ollama API URL</label><input id="cc-ollama_url" class="mono" value="${esc(c.ollama_url)}"></div>
            <div class="fg full">
              <label><span>${this._t("Hauptmodell (Live-Wechsel)", "Primary model (live switch)")}</span></label>
              <div class="row">
                <select id="cc-model_name" class="mono">${modelOpts}</select>
                <button type="button" class="btn ghost sm" data-act="core-models-refresh" title="${this._t("Ollama-Modelle neu einlesen", "Refresh Ollama models")}">↻</button>
              </div>
            </div>
            <div class="fg">
              <label><span>${this._t("Kontext-Fenster (num_ctx)", "Context Window (num_ctx)")}</span></label>
              <select id="cc-ollama_num_ctx" class="mono">${ctxOpts}</select>
            </div>
            <div class="fg">
              <label><span>${this._t("VRAM Keep-Alive", "VRAM Keep-Alive")}</span></label>
              <select id="cc-ollama_keep_alive" class="mono">${keepAliveOpts}</select>
            </div>
            <div class="fg full">
              <label>
                <span>${this._t("Embedding-Modell", "Embedding model")}</span>
                <span style="color:var(--amber); font-weight:400;"><input id="cc-unlock-embed" type="checkbox" style="width:auto; margin-right:4px;">${this._t("Entsperren", "Unlock")}</span>
              </label>
              <input id="cc-embed_model" class="mono" value="${esc(c.embed_model)}" disabled>
              <div class="small">${this._t(
                "Achtung: Ein Wechsel ändert die Vektordimensionen der bestehenden ChromaDB!",
                "Warning: Changing this alters the vector dimensions of the existing ChromaDB!"
              )}</div>
            </div>
            <div class="fg full">
              <div class="trow">
                <div><div class="tt">${this._t("VRAM-Warmup beim Start", "VRAM warmup on start")}</div><div class="td">${this._t("Lädt das Hauptmodell beim Serverstart direkt in die GPU", "Pre-loads the primary model into GPU VRAM at server startup")}</div></div>
                <label class="switch"><input id="cc-warmup_on_start" type="checkbox" ${c.warmup_on_start ? "checked" : ""}><i></i></label>
              </div>
            </div>
          </div>
        </div>

        <div class="card">
          <h2>${this._t("TTS-Proxy & HA-Bridge", "TTS Proxy & HA Bridge")}</h2>
          <div class="form-grid">
            <div class="fg full">
              <div class="trow">
                <div><div class="tt">${this._t("TTS-Proxy aktiv", "TTS proxy enabled")}</div><div class="td">${this._t("Leitet /v1/audio/speech an den lokalen TTS-Server weiter", "Forwards /v1/audio/speech to the local TTS server")}</div></div>
                <label class="switch mag"><input id="cc-qwen_tts_enabled" type="checkbox" ${c.qwen_tts_enabled ? "checked" : ""}><i></i></label>
              </div>
            </div>
            <div class="fg full"><label>${this._t("TTS Ziel-URL", "TTS target URL")}</label><input id="cc-qwen_real_url" class="mono" value="${esc(c.qwen_real_url)}"></div>
            <div class="fg full">
              <div class="trow">
                <div><div class="tt">${this._t("Home Assistant Sensor-Bridge", "Home Assistant sensor bridge")}</div><div class="td">${this._t("Sendet Status, Memory & Inferenzzeiten an HA", "Pushes status, memory stats & inference times to HA")}</div></div>
                <label class="switch"><input id="cc-ha_enabled" type="checkbox" ${c.ha_enabled ? "checked" : ""}><i></i></label>
              </div>
            </div>
            <div class="fg full"><label>Home Assistant URL</label><input id="cc-ha_url" class="mono" value="${esc(c.ha_url)}"></div>
          </div>
        </div>

        ${this._renderOllamaEngineCard()}

        <div class="card">
          <h2>${this._t("Gedächtnis & Hybrid-Suche", "Memory & Hybrid Search")}</h2>
          <div class="form-grid">
            <div class="fg"><label>${this._t("Halbwertszeit (Tage)", "Half-life (days)")}</label><input id="cc-half_life_days" type="number" step="0.5" value="${esc(c.half_life_days)}"></div>
            <div class="fg"><label>${this._t("Top Tagebuch-Treffer", "Top diary hits")}</label><input id="cc-top_diary_hits" type="number" value="${esc(c.top_diary_hits)}"></div>
            <div class="fg"><label>${this._t("Vektor-Gewichtung (0–1)", "Vector weight (0–1)")}</label><input id="cc-vector_weight" type="number" step="0.05" value="${esc(c.vector_weight)}"></div>
            <div class="fg"><label>${this._t("BM25-Gewichtung (0–1)", "BM25 weight (0–1)")}</label><input id="cc-bm25_weight" type="number" step="0.05" value="${esc(c.bm25_weight)}"></div>
            <div class="fg"><label>${this._t("Vektor-Pool Größe", "Vector pool size")}</label><input id="cc-vector_pool_size" type="number" value="${esc(c.vector_pool_size)}"></div>
            <div class="fg"><label>${this._t("Kurzzeit-Kontext (Msgs)", "Short-term context (msgs)")}</label><input id="cc-recent_history_limit" type="number" value="${esc(c.recent_history_limit)}"></div>
            <div class="fg"><label>${this._t("Graph max. pro Wort", "Graph max per word")}</label><input id="cc-graph_max_per_word" type="number" value="${esc(c.graph_max_per_word)}"></div>
            <div class="fg"><label>${this._t("Graph max. gesamt", "Graph max total")}</label><input id="cc-graph_max_total" type="number" value="${esc(c.graph_max_total)}"></div>
            <div class="fg"><label>${this._t("HA Buffer-Limit", "HA buffer limit")}</label><input id="cc-ha_buffer_limit" type="number" value="${esc(c.ha_buffer_limit)}"></div>
            <div class="fg"><label>${this._t("SQLite Archiv-Limit", "SQLite archive limit")}</label><input id="cc-archive_retention_limit" type="number" value="${esc(c.archive_retention_limit)}"></div>
          </div>
        </div>

        <div class="card">
          <h2>${this._t("Nachtwächter, Sprecher & Power", "Archiver, Speakers & Power")}</h2>
          <div class="form-grid">
            <div class="fg"><label>${this._t("Tagebuch nach Inaktivität (s)", "Archive after idle (s)")}</label><input id="cc-idle_archive_seconds" type="number" value="${esc(c.idle_archive_seconds)}"></div>
            <div class="fg"><label>${this._t("Prüfintervall (s)", "Check interval (s)")}</label><input id="cc-idle_check_interval" type="number" value="${esc(c.idle_check_interval)}"></div>
            <div class="fg"><label>${this._t("Archivar LLM-Timeout (s)", "Archiver LLM timeout (s)")}</label><input id="cc-archiver_timeout_seconds" type="number" value="${esc(c.archiver_timeout_seconds)}"></div>
            <div class="fg">
              <label>${this._t("Sleep-Modus", "Sleep mode")}</label>
              <select id="cc-sleep_mode">
                <option value="shutdown" ${c.sleep_mode === "shutdown" ? "selected" : ""}>shutdown (${this._t("Herunterfahren", "Power off")})</option>
                <option value="hibernate" ${c.sleep_mode === "hibernate" ? "selected" : ""}>hibernate (${this._t("Ruhezustand", "Hibernate")})</option>
                <option value="suspend" ${c.sleep_mode === "suspend" ? "selected" : ""}>suspend (${this._t("Standby Session 0", "Standby")})</option>
              </select>
            </div>
            <div class="fg full"><label>${this._t("Assistenten-Name (Identität & HA-Sensoren)", "Assistant name (Identity & HA sensors)")}</label><input id="cc-assistant_name" value="${esc(c.assistant_name || "Alice")}"></div>
            <div class="fg"><label>${this._t("Hauptsprecher (Admin)", "Primary speaker (Admin)")}</label><input id="cc-primary_speaker" value="${esc(c.primary_speaker)}"></div>
            <div class="fg"><label>${this._t("Gast-Sprecher", "Guest speaker")}</label><input id="cc-guest_speaker" value="${esc(c.guest_speaker)}"></div>
            <div class="fg full"><label>${this._t("Flüchtige Präfixe (je Zeile / Komma)", "Ephemeral prefixes (per line / comma)")}</label><textarea id="cc-ephemeral_prefixes" style="min-height:54px;">${esc((c.ephemeral_prefixes || []).join("\n"))}</textarea></div>
          </div>
        </div>

        <div class="card wide">
          <h2>${this._t("Dynamischer Tool-Router & Token-Komprimierung", "Dynamic Tool Router & Token Compression")}</h2>
          <div class="form-grid">
            <div class="fg full">
              <div class="trow">
                <div>
                  <div class="tt">${this._t("Dynamischer Tool-Router aktiv", "Dynamic tool router enabled")}</div>
                  <div class="td">${this._t("Filtert Werkzeuge passend zur Anfrage und spart massiv System-Tokens", "Filters tools per request and saves system prompt tokens")}</div>
                </div>
                <label class="switch"><input id="cc-tool_router_enabled" type="checkbox" ${c.tool_router_enabled !== false ? "checked" : ""}><i></i></label>
              </div>
            </div>

            <div class="fg">
              <label>${this._t("Routing-Strategie", "Routing strategy")}</label>
              <select id="cc-tool_routing_mode">
                <option value="hybrid" ${(c.tool_routing_mode || "hybrid") === "hybrid" ? "selected" : ""}>hybrid (${this._t("Regeln + Auto-Unlock", "Rules + auto-unlock")})</option>
                <option value="keywords" ${c.tool_routing_mode === "keywords" ? "selected" : ""}>keywords (${this._t("Strikt nach Regeln", "Strict rules")})</option>
                <option value="semantic" ${c.tool_routing_mode === "semantic" ? "selected" : ""}>semantic (Embedding Top-K)</option>
              </select>
            </div>
            <div class="fg">
              <label>${this._t("Stickiness nach Unlock (Turns)", "Post-unlock stickiness (turns)")}</label>
              <input id="cc-tool_group_stickiness_turns" type="number" min="0" max="20" value="${esc(c.tool_group_stickiness_turns ?? 3)}">
            </div>
            <div class="fg">
              <label>${this._t("Semantic Top-K Tools", "Semantic Top-K tools")}</label>
              <input id="cc-tool_semantic_top_k" type="number" min="3" max="60" value="${esc(c.tool_semantic_top_k ?? 12)}">
            </div>

            <div class="fg full">
              <label>${this._t("Immer aktive Tools / Wildcards (je Zeile oder Komma)", "Always-active tools / wildcards (per line or comma)")}</label>
              <textarea id="cc-tool_always_active" class="mono" style="min-height:68px;">${esc((c.tool_always_active || []).join("\n"))}</textarea>
            </div>

            <div class="fg full">
              <label>${this._t("On-Demand Tool-Gruppen (Format: name: pat1, pat2 = kw1, kw2 · !name deaktiviert)", "On-demand tool groups (format: name: pat1, pat2 = kw1, kw2 · !name disables)")}</label>
              <textarea id="cc-tool_groups" class="mono" style="min-height:92px;">${esc(toolGroupsText)}</textarea>
            </div>

            <div class="fg full">
              <div class="trow">
                <div>
                  <div class="tt">${this._t("Tool-Beschreibungen komprimieren", "Compress tool descriptions")}</div>
                  <div class="td">${this._t("Kürzt lange Docstrings vor der Weiterleitung an Ollama", "Truncates verbose tool docstrings before forwarding to Ollama")}</div>
                </div>
                <label class="switch mag"><input id="cc-tool_compress_descriptions" type="checkbox" ${c.tool_compress_descriptions !== false ? "checked" : ""}><i></i></label>
              </div>
            </div>
            <div class="fg">
              <label>${this._t("Max. Zeichen Tool-Beschreibung", "Max tool description chars")}</label>
              <input id="cc-tool_max_desc_chars" type="number" min="40" max="1000" value="${esc(c.tool_max_desc_chars ?? 160)}">
            </div>
            <div class="fg">
              <label>${this._t("Max. Zeichen Parameter-Hilfe", "Max parameter description chars")}</label>
              <input id="cc-tool_max_param_chars" type="number" min="20" max="500" value="${esc(c.tool_max_param_chars ?? 80)}">
            </div>

            <div class="fg full">
              <div class="trow">
                <div>
                  <div class="tt">${this._t("Parameter-Hilfetexte ebenfalls kürzen", "Compress parameter descriptions")}</div>
                  <div class="td">${this._t("Stutzt auch einzelne Parameter-Beschreibungen im JSON-Schema", "Also trims per-parameter descriptions in the JSON schema")}</div>
                </div>
                <label class="switch mag"><input id="cc-tool_compress_param_descriptions" type="checkbox" ${c.tool_compress_param_descriptions !== false ? "checked" : ""}><i></i></label>
              </div>
            </div>
          </div>
        </div>

        <div class="card wide">
          <h2>${this._t("Server & Datenbank-Pfade (Neustart erforderlich)", "Server & Database Paths (restart required)")}</h2>
          <div class="form-grid">
            <div class="fg"><label>Bind-Host</label><input id="cc-server_host" class="mono" value="${esc(c.server_host)}"></div>
            <div class="fg"><label>${this._t("Server-Port", "Server port")}</label><input id="cc-server_port" type="number" value="${esc(c.server_port)}"></div>
            <div class="fg"><label>${this._t("ChromaDB Pfad", "ChromaDB path")}</label><input id="cc-chroma_path" class="mono" value="${esc(c.chroma_path)}"></div>
            <div class="fg"><label>ChromaDB Collection</label><input id="cc-chroma_collection" class="mono" value="${esc(c.chroma_collection)}"></div>
            <div class="fg"><label>${this._t("KùzuDB Pfad", "KùzuDB path")}</label><input id="cc-kuzu_path" class="mono" value="${esc(c.kuzu_path)}"></div>
            <div class="fg"><label>${this._t("SQLite Buffer-Datei", "SQLite buffer file")}</label><input id="cc-db_name" class="mono" value="${esc(c.db_name)}"></div>
          </div>
          <div class="row" style="justify-content:flex-end; margin-top:14px;">
            <button class="btn" data-act="core-cfg-save">${this._t("AI Core Konfiguration live speichern", "Save AI Core configuration live")}</button>
          </div>
        </div>
      </div>`;
  },

  _viewAICorePrompt() {
    const c = this._coreConfig;
    if (!c) return `<div class="loading">${this._t("Lade Archivar-Prompt…", "Loading archiver prompt…")}</div>`;
    return `<div class="card">
      <h2>${this._t("Archivar-Prompt (Tagebuch & Fakten-Extraktion)", "Archiver Prompt (Diary & Fact Extraction)")}</h2>
      <div class="sub">${this._t(
        "Klicke auf einen Platzhalter zum Einfügen. Änderungen greifen sofort für den nächsten Archivar-Lauf.",
        "Click any placeholder to insert it. Changes apply immediately on the next archiver run."
      )}</div>
      <div class="chips" id="cc-prompt-chips" style="margin-bottom:10px;">${this._promptChipsHtml(c.archiver_prompt || "")}</div>
      <textarea id="cc-archiver_prompt" style="min-height:420px;">${esc(c.archiver_prompt || "")}</textarea>
      <div class="row wrap" style="justify-content:flex-end; margin-top:12px;">
        <button class="btn danger sm" data-act="core-prompt-reset">${this._t("Auf Standard zurücksetzen", "Reset to default")}</button>
        <button class="btn" data-act="core-prompt-save">${this._t("Prompt speichern", "Save prompt")}</button>
      </div>
    </div>`;
  },

  _promptChipsHtml(text) {
    return PROMPT_PLACEHOLDERS.map((ph) => {
      const ok = text.includes(ph);
      return `<button type="button" class="chip ${ok ? "g" : "r"}" data-act="insert-ph" data-ph="${ph}">${ph} ${ok ? "✓" : "!"}</button>`;
    }).join("");
  },

  _viewAICoreSecurity() {
    const c = this._coreConfig;
    const sec = this._coreSecrets || {};
    if (!c) return `<div class="loading">${this._t("Lade Sicherheitseinstellungen…", "Loading security settings…")}</div>`;
    const ha = sec.HA_TOKEN || {};
    const adm = sec.ADMIN_API_KEY || {};

    return `
      <div class="cols-3">
        <div class="card">
          <h2>${this._t("Endpunkt-Schutz", "Endpoint Protection")}</h2>
          <div class="sub">${this._t("Bearer-Schutz direkt auf AI Core umschalten.", "Toggle Bearer authentication per endpoint on AI Core.")}</div>
          <div class="list">
            ${[
              ["protect_sleep", "POST /sleep", this._t("Herunterfahren / Standby absichern", "Protect shutdown / standby")],
              ["protect_wake", "POST /wake", this._t("Aufwach-Signal absichern", "Protect wake signal")],
              ["protect_chat", "POST /v1/chat/completions", this._t("Schützt auch /api/chat", "Also protects /api/chat")],
              ["protect_tts", "POST /v1/audio/speech", this._t("TTS Proxy & /v1/voices", "TTS proxy & /v1/voices")],
              ["protect_models", "GET /v1/models & /api/tags", this._t("Modell-Discovery absichern", "Protect model discovery")],
            ]
              .map(
                ([k, t, d]) => `
              <div class="trow">
                <div><div class="tt mono">${t}</div><div class="td">${d}</div></div>
                <label class="switch mag"><input id="cs-${k}" type="checkbox" ${c[k] ? "checked" : ""}><i></i></label>
              </div>`
              )
              .join("")}
          </div>
        </div>

        <div class="card">
          <h2>Secrets Manager (AI Core)</h2>
          <div class="sub">${this._t(
            "Write-Only in .secrets.env. Bei Key-Rotation synchronisiert Home Assistant den neuen Key automatisch.",
            "Write-only in .secrets.env. Rotating the key automatically syncs it back into Home Assistant."
          )}</div>
          <div class="fg" style="margin-bottom:12px;">
            <label><span>HA_TOKEN</span><span class="mono" style="color:${ha.configured ? "var(--lime)" : "var(--amber)"}">${esc(ha.configured ? ha.masked : this._t("nicht gesetzt", "not set"))}</span></label>
            <div class="row">
              <input id="cs-ha-token" type="password" placeholder="${this._t("Neuen HA-Token setzen…", "Set new HA token…")}">
              <button class="btn sm" data-act="core-secret-set" data-key="HA_TOKEN">${this._t("Setzen", "Set")}</button>
            </div>
          </div>
          <div class="fg" style="margin-bottom:12px;">
            <label><span>ADMIN_API_KEY</span><span class="mono" style="color:var(--cyan)">${esc(adm.configured ? adm.masked : this._t("nicht gesetzt", "not set"))}</span></label>
            <div class="row">
              <input id="cs-admin-key" type="password" placeholder="${this._t("Eigenen Key (min. 16 Zeichen)…", "Custom key (min. 16 chars)…")}">
              <button class="btn ghost sm" data-act="core-secret-set" data-key="ADMIN_API_KEY">${this._t("Setzen", "Set")}</button>
            </div>
          </div>
          <button class="btn mag" style="width:100%;" data-act="core-secret-rotate">${this._t("ADMIN_API_KEY rotieren (Auto-Sync)", "Rotate ADMIN_API_KEY (Auto-Sync)")}</button>
          ${this._rotatedKey ? `<div class="notice cyan" style="margin-top:10px;"><b>${this._t("Neuer Key (automatisch in HA gespeichert):", "New key (auto-synced to HA):")}</b><br><code class="mono" style="word-break:break-all;">${esc(this._rotatedKey)}</code></div>` : ""}
        </div>

        <div class="card">
          <h2>${this._t("Netzwerk, IP-Whitelist & CORS", "Network, IP Whitelist & CORS")}</h2>
          <div class="trow" style="margin-bottom:10px;">
            <div><div class="tt">${this._t("IP-Whitelist aktiv", "IP whitelist enabled")}</div><div class="td">${this._t("Blockiert fremde IPs auf AI Core", "Blocks unlisted IPs on AI Core")}</div></div>
            <label class="switch"><input id="cs-ip_whitelist_enabled" type="checkbox" ${c.ip_whitelist_enabled ? "checked" : ""}><i></i></label>
          </div>
          <div class="fg" style="margin-bottom:8px;"><label>${this._t("Erlaubte IPs / Netze", "Allowed IPs / CIDRs")}</label><textarea id="cs-ip_whitelist" style="min-height:54px;">${esc((c.ip_whitelist || []).join("\n"))}</textarea></div>
          <div class="fg" style="margin-bottom:8px;"><label>${this._t("Vertraute Proxys", "Trusted proxies")}</label><textarea id="cs-trusted_proxies" style="min-height:48px;">${esc((c.trusted_proxies || []).join("\n"))}</textarea></div>
          <div class="fg" style="margin-bottom:12px;"><label>CORS Allowed Origins</label><textarea id="cs-allowed_origins" style="min-height:48px;">${esc((c.allowed_origins || []).join("\n"))}</textarea></div>
          <button class="btn" style="width:100%;" data-act="core-sec-save">${this._t("Sicherheit & Schutz speichern", "Save security settings")}</button>
        </div>
      </div>

      <div class="card">
        <div class="row wrap" style="justify-content:space-between; margin-bottom:8px;">
          <h2 style="margin:0; flex:1;">AI Core Manifest</h2>
          <button class="btn ghost sm" data-act="core-manifest">${this._t("Manifest abrufen", "Fetch manifest")}</button>
        </div>
        ${this._coreManifest ? `<pre class="manifest">${esc(JSON.stringify(this._coreManifest, null, 2))}</pre>` : `<div class="small">${this._t("Klicke auf „Manifest abrufen“, um die Capabilities deines AI-Core-Endpunkts anzuzeigen.", "Click 'Fetch manifest' to inspect your AI Core endpoint capabilities.")}</div>`}
      </div>`;
  },

  _viewAICoreLogs() {
    return `<div class="card">
      <div class="row wrap" style="justify-content:space-between; margin-bottom:10px;">
        <h2 style="margin:0; flex:1;">${this._t("AI Core Live-Protokoll", "AI Core Live Logs")}</h2>
        <select id="cc-log-level" style="width:auto;">
          <option value="ALL" ${this._logLevel === "ALL" ? "selected" : ""}>${this._t("Alle Level", "All levels")}</option>
          <option value="INFO" ${this._logLevel === "INFO" ? "selected" : ""}>INFO</option>
          <option value="WARN" ${this._logLevel === "WARN" ? "selected" : ""}>WARN</option>
          <option value="ERROR" ${this._logLevel === "ERROR" ? "selected" : ""}>ERROR</option>
        </select>
        <input id="cc-log-search" type="search" placeholder="${this._t("Logs filtern…", "Filter logs…")}" value="${esc(this._logFilter)}" style="width:200px;">
        <button class="btn ghost sm" data-act="core-logs-refresh">${this._t("Aktualisieren", "Refresh")}</button>
      </div>
      <div class="logbox" id="cc-log-box">${this._coreLogsHtml()}</div>
    </div>`;
  },

  _coreLogsHtml() {
    const q = this._logFilter.trim().toLowerCase();
    const list = (this._coreLogs || []).filter((e) => {
      if (this._logLevel !== "ALL" && e.level !== this._logLevel) return false;
      if (q && !`${e.tag} ${e.message} ${e.ts}`.toLowerCase().includes(q)) return false;
      return true;
    });
    if (!list.length) return `<div class="empty">${this._t("Keine passenden Log-Einträge.", "No matching log entries.")}</div>`;
    return list
      .map(
        (e) => `<div class="lline ${esc(e.level)}">
          <span class="ts">${esc(e.ts)}</span>
          <span class="tg">[${esc(e.tag)}]</span>
          <span class="mg">${esc(e.message)}</span>
        </div>`
      )
      .join("");
  },

  _renderCoreLogsOnly() {
    const box = this.shadowRoot.getElementById("cc-log-box");
    if (!box) return;
    box.innerHTML = this._coreLogsHtml();
    box.scrollTop = box.scrollHeight;
  },

  _viewAICoreInspector() {
    if (this._corePromptError) {
      return `<div class="card">
        <h2>Prompt-Inspektor</h2>
        <div class="notice red">${esc(this._corePromptError)}</div>
        <div class="small" style="margin-top:8px;">${this._t(
          "Hinweis: Stelle sicher, dass auf AI Core die Endpunkte GET & DELETE /api/admin/v1/debug/prompts aktiv sind.",
          "Note: Make sure GET & DELETE /api/admin/v1/debug/prompts are active on AI Core."
        )}</div>
        <div class="row" style="margin-top:12px;">
          <button class="btn ghost sm" data-act="core-insp-refresh">${this._t("Erneut versuchen", "Retry")}</button>
        </div>
      </div>`;
    }

    const list = this._corePrompts || [];
    if (!list.length) {
      return `<div class="card">
        <div class="row wrap" style="justify-content:space-between; margin-bottom:8px;">
          <h2 style="margin:0; flex:1;">${this._t("Prompt-Inspektor (Ollama Payloads)", "Prompt Inspector (Ollama Payloads)")}</h2>
          <button class="btn ghost sm" data-act="core-insp-refresh">${this._t("Aktualisieren", "Refresh")}</button>
        </div>
        <div class="empty">${this._t(
          "Noch keine Anfrage mitgeschnitten. Schicke eine Nachricht über Assist, Agent oder Sonos und klicke auf Aktualisieren.",
          "No request captured yet. Send a message via Assist, Agent, or Sonos and click Refresh."
        )}</div>
      </div>`;
    }

    const idx = Math.min(Math.max(0, this._corePromptIdx || 0), list.length - 1);
    const e = list[idx];
    const st = e.stats || {};
    const resp = e.response || null;

    const optionsHtml = list
      .map((item, i) => {
        const s = item.stats || {};
        const dur = item.response?.total_s != null ? ` · ${item.response.total_s}s` : "";
        const tag = item.is_system ? " [SYS]" : item.is_ephemeral ? " [TMP]" : "";
        const totalTools = s.tools_incoming_count ?? s.tool_count ?? 0;
        const savedTxt = s.est_tokens_tools_saved > 0 ? ` (-${s.est_tokens_tools_saved} Tok)` : "";
        const label = `#${i + 1} · ${item.timestamp || "?"} · ${item.speaker || "?"}${tag} · ~${s.est_tokens_total || 0} Tok · ${s.tool_count || 0}/${totalTools} Tools${savedTxt}${dur}`;
        return `<option value="${i}" ${i === idx ? "selected" : ""}>${esc(label)}</option>`;
      })
      .join("");

    const msgsHtml = (e.messages || [])
      .map((m) => {
        const role = m.role || "unknown";
        const chipCls = role === "user" ? "g" : role === "assistant" ? "" : "v";
        const content =
          typeof m.content === "string" ? m.content : JSON.stringify(m.content, null, 2);
        const toolCalls = m.tool_calls
          ? `\n[tool_calls]: ${JSON.stringify(m.tool_calls, null, 2)}`
          : "";
        return `<div class="item">
          <div class="grow">
            <div class="t"><span class="chip ${chipCls}">${esc(role)}</span></div>
            <div class="msg mono" style="font-size:12px;">${esc(content + toolCalls)}</div>
          </div>
        </div>`;
      })
      .join("");

    const toolsHtml = (e.tools || [])
      .map((t) => {
        const props = Object.keys(t.parameters?.properties || {});
        return `<div class="item">
          <div class="grow">
            <div class="t">
              <b style="color:var(--cyan);">${esc(t.name)}</b>
              ${props.length ? `<span class="chip x">${esc(props.join(", "))}</span>` : ""}
            </div>
            ${t.description ? `<div class="small">${esc(t.description)}</div>` : ""}
          </div>
        </div>`;
      })
      .join("");

    return `
      <div class="card">
        <div class="row wrap" style="justify-content:space-between; margin-bottom:12px;">
          <h2 style="margin:0; flex:1;">${this._t("Prompt-Inspektor (Ollama Payloads)", "Prompt Inspector (Ollama Payloads)")}</h2>
          <button class="btn ghost sm" data-act="core-insp-refresh">${this._t("Aktualisieren", "Refresh")}</button>
          <button class="btn ghost sm" data-act="core-insp-copy">${this._t("Roh-JSON kopieren", "Copy Raw JSON")}</button>
          <button class="btn danger sm" data-act="core-insp-clear">${this._t("Verlauf leeren", "Clear")}</button>
        </div>

        <div class="fg" style="margin-bottom:12px;">
          <label>${this._t(`Mitgeschnittene Anfrage (${list.length} im RAM)`, `Captured Request (${list.length} in RAM)`)}</label>
          <select id="cc-insp-select" class="mono">${optionsHtml}</select>
        </div>

        <div class="chips" style="margin-bottom:14px;">
          <span class="chip">${esc(e.assistant_name || "AI Core")}</span>
          <span class="chip v">${esc(e.model || "?")}</span>
          <span class="chip x">${esc(e.endpoint || "/v1/chat/completions")}</span>
          <span class="chip g">${this._t("Sprecher", "Speaker")}: ${esc(e.speaker || "?")}</span>
          ${e.is_system ? `<span class="chip a">System-Prompt</span>` : ""}
          ${e.is_ephemeral ? `<span class="chip a">${this._t("Flüchtig", "Ephemeral")}</span>` : ""}
          ${resp?.total_s != null ? `<span class="chip">${resp.total_s}s (TTFT ${resp.ttft_s ?? "?"}s)</span>` : ""}
        </div>

        <div class="tiles">
          <div class="tile c"><b>~${st.est_tokens_total || 0}</b><span>${this._t("Tokens Gesamt", "Total Tokens")}</span></div>
          <div class="tile"><b>~${st.est_tokens_base_sys || 0}</b><span>${this._t("Basis-Prompt", "Base System")}</span></div>
          <div class="tile m"><b>~${st.est_tokens_injection || 0}</b><span>${this._t("Memory-Injektion", "Memory Inject")}</span></div>
          <div class="tile"><b>~${st.est_tokens_messages || 0}</b><span>${this._t("Verlauf & Turn", "History & Turn")}</span></div>
          <div class="tile a"><b>~${st.est_tokens_tools || 0}</b><span>Tools (${st.tool_count || 0}/${st.tools_incoming_count ?? st.tool_count ?? 0})</span></div>
          <div class="tile"><b>-${st.est_tokens_tools_saved || 0}</b><span>${this._t("Tool-Tokens gespart", "Tool Tokens Saved")}${st.est_tokens_tools_raw > 0 ? ` (${Math.round(((st.est_tokens_tools_saved || 0) / st.est_tokens_tools_raw) * 100)}%)` : ""}</span></div>
          <div class="tile"><b>${st.graph_hits || 0}G · ${st.diary_hits || 0}T · ${st.recent_msgs || 0}H</b><span>${this._t("Memory-Treffer", "Memory Hits")}</span></div>
        </div>
      </div>

      <div class="card">
        <details open>
          <summary style="cursor:pointer; font-weight:700; color:var(--cyan); letter-spacing:0.06em; text-transform:uppercase; font-size:12.5px;">
            1. ${this._t("Injiziertes Gedächtnis & Kontext", "Injected Memory & Context")} (~${st.est_tokens_injection || 0} Tokens)
          </summary>
          <div style="margin-top:10px;">
            ${
              e.memory_injection
                ? `<pre class="manifest" style="max-height:360px; white-space:pre-wrap;">${esc(e.memory_injection)}</pre>`
                : `<div class="small">${this._t("Keine Gedächtnis-Injektion bei diesem Turn (z. B. System- oder flüchtige Anfrage).", "No memory injection for this turn (e.g. system or ephemeral request).")}</div>`
            }
          </div>
        </details>
      </div>

      <div class="card">
        <details>
          <summary style="cursor:pointer; font-weight:700; color:var(--cyan); letter-spacing:0.06em; text-transform:uppercase; font-size:12.5px;">
            2. ${this._t("Basis-System-Prompt (von Home Assistant)", "Base System Prompt (from Home Assistant)")} (~${st.est_tokens_base_sys || 0} Tokens)
          </summary>
          <div style="margin-top:10px;">
            <pre class="manifest" style="max-height:380px; white-space:pre-wrap;">${esc(e.base_system_prompt || "")}</pre>
          </div>
        </details>
      </div>

      <div class="card">
        <details open>
          <summary style="cursor:pointer; font-weight:700; color:var(--cyan); letter-spacing:0.06em; text-transform:uppercase; font-size:12.5px;">
            3. ${this._t("Nachrichten-Verlauf & Anfrage", "Message History & Prompt")} (${(e.messages || []).length})
          </summary>
          <div class="list scroll-list" style="margin-top:10px; max-height:420px;">
            ${msgsHtml || `<div class="empty">${this._t("Keine Nachrichten", "No messages")}</div>`}
          </div>
        </details>
      </div>

      ${
        resp
          ? `<div class="card">
              <details open>
                <summary style="cursor:pointer; font-weight:700; color:var(--cyan); letter-spacing:0.06em; text-transform:uppercase; font-size:12.5px;">
                  4. ${this._t("Modellantwort", "Model Response")} (${resp.total_s ?? "?"}s)
                </summary>
                <div style="margin-top:10px;">
                  <pre class="manifest" style="max-height:320px; white-space:pre-wrap;">${esc(resp.text || "")}</pre>
                </div>
              </details>
            </div>`
          : ""
      }

      <div class="card">
        <details>
          <summary style="cursor:pointer; font-weight:700; color:var(--cyan); letter-spacing:0.06em; text-transform:uppercase; font-size:12.5px;">
            5. ${this._t("Übergebene Werkzeuge (Tools)", "Passed Tools")} (${st.tool_count || 0}/${st.tools_incoming_count ?? st.tool_count ?? 0} · ~${st.est_tokens_tools || 0} Tok${st.est_tokens_tools_saved > 0 ? `, -${st.est_tokens_tools_saved} ${this._t("gespart", "saved")}` : ""})
          </summary>
          ${
            e.tool_routing
              ? `<div class="chips" style="margin-top:10px;">
                  <span class="chip">${this._t("Modus", "Mode")}: ${esc(e.tool_routing.mode || "?")}</span>
                  ${(e.tool_routing.active_groups || []).length ? `<span class="chip g">${this._t("Aktiv", "Active")}: ${esc(e.tool_routing.active_groups.join(", "))}</span>` : ""}
                  ${(e.tool_routing.unlocked_groups || []).length ? `<span class="chip v">Unlocked: ${esc(e.tool_routing.unlocked_groups.join(", "))}</span>` : ""}
                  ${(e.tool_routing.locked_groups || []).length ? `<span class="chip a">${this._t("Gesperrt", "Locked")}: ${esc(e.tool_routing.locked_groups.join(", "))}</span>` : ""}
                </div>`
              : ""
          }
          <div class="list scroll-list" style="margin-top:10px; max-height:380px;">
            ${toolsHtml || `<div class="empty">${this._t("Keine Tools übergeben", "No tools passed")}</div>`}
          </div>
        </details>
      </div>

      <div class="card">
        <details>
          <summary style="cursor:pointer; font-weight:700; color:var(--cyan); letter-spacing:0.06em; text-transform:uppercase; font-size:12.5px;">
            6. ${this._t("Komplettes Ollama Roh-JSON (raw_payload)", "Full Ollama Raw JSON (raw_payload)")}
          </summary>
          <div style="margin-top:10px;">
            <pre class="manifest" style="max-height:480px;">${esc(JSON.stringify(e.raw_payload || {}, null, 2))}</pre>
          </div>
        </details>
      </div>`;
  },

  async _copyInspectorJson() {
    const list = this._corePrompts || [];
    const idx = Math.min(Math.max(0, this._corePromptIdx || 0), list.length - 1);
    const entry = list[idx];
    if (!entry) return;
    const ok = await copyText(JSON.stringify(entry.raw_payload || entry, null, 2));
    this._toast(
      ok
        ? this._t("Ollama Roh-JSON in die Zwischenablage kopiert!", "Ollama raw JSON copied to clipboard!")
        : this._t("Kopieren fehlgeschlagen.", "Copy failed."),
      !ok
    );
  },
};