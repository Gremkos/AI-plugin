/*
 * AI Studio — AI Core Bridge, Configuration, Security, Logs & Memory CRUD
 */

import { PROMPT_PLACEHOLDERS, esc, fmtBytes, fmtDur, parseList } from "./utils.js";
import { sectionCard, value } from "./forms.js";

// ── Data Loaders ───────────────────────────────────────────────────────────

export async function loadCoreStatus(panel) {
  try {
    panel._coreStatus = await panel._ws("ai_plugin/core/status");
  } catch (e) {
    panel._coreStatus = { enabled: panel._coreEnabled(), online: false, error: e.message || String(e) };
  }
}

export async function loadCoreDetails(panel) {
  await loadCoreStatus(panel);
  if (!panel._coreStatus?.online) {
    panel._renderMain();
    return;
  }
  const jobs = [];
  if (panel._coreSub === "config" || panel._coreSub === "prompt" || panel._coreSub === "security") {
    jobs.push(
      panel._ws("ai_plugin/core/config")
        .then((r) => {
          panel._coreConfig = r.config;
        })
        .catch(() => {})
    );
  }
  if (panel._coreSub === "config") {
    jobs.push(
      panel._ws("ai_plugin/core/ollama/models")
        .then((r) => {
          panel._coreModels = r.installed || [];
        })
        .catch(() => {})
    );
  }
  if (panel._coreSub === "security") {
    jobs.push(
      panel._ws("ai_plugin/core/secrets")
        .then((r) => {
          panel._coreSecrets = r.secrets || {};
        })
        .catch(() => {})
    );
  }
  if (panel._coreSub === "logs") {
    jobs.push(
      panel._ws("ai_plugin/core/logs", { limit: 180 })
        .then((r) => {
          panel._coreLogs = r.entries || [];
        })
        .catch(() => {})
    );
  }
  await Promise.all(jobs);
  panel._renderMain();
}

export async function loadCoreMemory(panel, rerenderListOnly = false) {
  const reqId = ++panel._coreMemReqId;
  const sub = panel._memSub;
  panel._coreMemError = null;

  if (!panel._coreEnabled() || !panel._coreStatus?.online) {
    panel._coreMemData = { total: 0, items: [] };
    if (rerenderListOnly) renderCoreMemListOnly(panel);
    else panel._renderMain();
    return;
  }

  try {
    let data = { total: 0, items: [] };
    if (sub === "core_buffer") {
      data = await panel._ws("ai_plugin/core/memory/buffer", {
        q: panel._coreMemSearch,
        archived: panel._coreBufFilter,
        limit: 120,
      });
    } else if (sub === "core_diary") {
      data = await panel._ws("ai_plugin/core/memory/diary", {
        q: panel._coreMemSearch,
        limit: 80,
      });
    } else if (sub === "core_graph") {
      data = await panel._ws("ai_plugin/core/memory/graph", {
        q: panel._coreMemSearch,
        limit: 200,
      });
    }
    if (reqId !== panel._coreMemReqId || panel._memSub !== sub) return;
    panel._coreMemData = data;
  } catch (e) {
    if (reqId !== panel._coreMemReqId || panel._memSub !== sub) return;
    panel._coreMemData = { total: 0, items: [] };
    panel._coreMemError = e.message || String(e);
    panel._toast(`AI Core Memory: ${panel._coreMemError}`, true);
  }

  if (rerenderListOnly) renderCoreMemListOnly(panel);
  else panel._renderMain();
}

// ── Studio Quick Card ──────────────────────────────────────────────────────

export function renderCoreQuickCard(panel) {
  const cs = panel._coreStatus;
  if (!panel._coreEnabled()) {
    return `<div class="card">
      <h2>AI Core Bridge</h2>
      <div class="sub">${panel._t(
        "Kein externer AI-Core-Server verbunden. Du kannst jederzeit einen eigenen Endpunkt im Tab „AI Core“ anbinden.",
        "No external AI Core server connected. You can link any compatible endpoint in the 'AI Core' tab at any time."
      )}</div>
      <button class="btn sm" data-tab="aicore">${panel._t("AI Core einrichten", "Set up AI Core")}</button>
    </div>`;
  }

  if (!cs || !cs.online) {
    return `<div class="card">
      <h2>${panel._t("AI Core · Offline / Schläft", "AI Core · Offline / Sleeping")}</h2>
      <div class="notice amber" style="margin-bottom:12px;">${esc(cs?.error || panel._t("AI Core ist aktuell nicht erreichbar.", "AI Core is currently unreachable."))}</div>
      <dl class="kv" style="margin-bottom:12px;">
        <dt>${panel._t("Endpunkt", "Endpoint")}</dt><dd>${esc((cs?.url || "") + (cs?.api_prefix || ""))}</dd>
      </dl>
      <div class="row wrap">
        ${cs?.wol_mac ? `<button class="btn mag sm" data-act="core-wol">${panel._t("PC aufwecken (Wake-on-LAN)", "Wake host (Wake-on-LAN)")}</button>` : ""}
        <button class="btn ghost sm" data-act="recheck">${panel._t("Erneut prüfen", "Check again")}</button>
        <button class="btn ghost sm" data-tab="aicore">${panel._t("Einstellungen", "Settings")}</button>
      </div>
    </div>`;
  }

  const d = cs.data || {};
  const ol = d.ollama || {};
  const mem = d.memory || {};
  const act = d.activity || {};
  const inf = d.last_inference || {};
  const qwen = d.qwen_tts || {};
  const loaded = ol.loaded_models || [];

  const countdownText =
    act.pending_messages > 0 && act.archive_countdown_seconds != null
      ? panel._t(
          `${act.pending_messages} offen · Tagebuch in ${fmtDur(act.archive_countdown_seconds)}`,
          `${act.pending_messages} pending · archive in ${fmtDur(act.archive_countdown_seconds)}`
        )
      : panel._t(
          `${act.idle_minutes || 0} min inaktiv · Buffer sauber`,
          `${act.idle_minutes || 0} min idle · buffer clean`
        );

  return `<div class="card">
    <h2>AI Core · Live</h2>
    <div class="linkhead">
      <span class="dot ${d.worker?.status === "busy" ? "warn" : "ok"}"></span>
      <b>${esc(d.worker?.status === "busy" ? d.worker.task || panel._t("Arbeitet", "Busy") : panel._t("Bereit", "Ready"))}</b>
      <span class="small">Uptime ${fmtDur(d.uptime_seconds)}</span>
      <div class="hspace"></div>
      <button class="btn sm" data-act="core-load">${panel._t("VRAM Laden", "Load VRAM")}</button>
      <button class="btn ghost sm" data-act="core-unload">${panel._t("Entladen", "Unload")}</button>
    </div>

    <dl class="kv" style="margin:8px 0 12px;">
      <dt>Ollama VRAM</dt>
      <dd>${ol.reachable ? (loaded.length ? `${fmtBytes(ol.vram_used_bytes)} (${loaded.map((m) => m.name).join(", ")})` : panel._t("Kalt (0 MB VRAM)", "Cold (0 MB VRAM)")) : "Ollama offline"}</dd>
      <dt>${panel._t("Gedächtnis", "Memory")}</dt>
      <dd>${mem.diary_entries || 0} ${panel._t("Tagebücher", "diary")} · ${mem.graph_facts || 0} ${panel._t("Graph-Fakten", "graph facts")} · ${mem.buffer_total || 0} Buffer</dd>
      <dt>${panel._t("Nachtwächter", "Archiver")}</dt><dd>${esc(countdownText)}</dd>
      <dt>${panel._t("Letzte Inferenz", "Last inference")}</dt>
      <dd>${inf.total_s != null ? `${inf.total_s}s (TTFT ${inf.ttft_s}s · ${esc(inf.speaker || "?")})` : panel._t("noch keine", "none yet")}</dd>
      <dt>${panel._t("TTS-Proxy", "TTS Proxy")}</dt>
      <dd>${qwen.enabled ? (qwen.reachable === false ? panel._t("Aktiv (Port nicht erreichbar!)", "Active (port unreachable!)") : panel._t("Aktiv", "Active")) : panel._t("Deaktiviert", "Disabled")}</dd>
    </dl>

    <div class="act-grid">
      <button class="act-tile" data-act="core-action" data-action="archive-now">
        <strong>${panel._t("Tagebuch jetzt schreiben", "Archive diary now")}</strong>
        <span>${panel._t("Offene Nachrichten sofort auswerten", "Process pending messages immediately")}</span>
      </button>
      <button class="act-tile" data-act="core-action" data-action="push-ha">
        <strong>${panel._t("HA-Sensoren syncen", "Sync HA sensors")}</strong>
        <span>${panel._t("Stats & Buffer an HA pushen", "Push stats & buffer to HA")}</span>
      </button>
      <button class="act-tile" data-act="core-action" data-action="wake">
        <strong>${panel._t("Wake / Bereit", "Wake / Ready")}</strong>
        <span>${panel._t("Idle-Timer zurücksetzen", "Reset idle timer")}</span>
      </button>
      <button class="act-tile danger" data-act="core-sleep">
        <strong>${panel._t("AI Core schlafen legen", "Put AI Core to sleep")}</strong>
        <span>${panel._t("Archiviert & startet", "Archives & triggers")} ${esc(d.security?.sleep_mode || "shutdown")}</span>
      </button>
    </div>
  </div>`;
}

// ── VIEW 2: AI CORE ────────────────────────────────────────────────────────

export function viewAICore(panel) {
  const connCard = sectionCard(panel, "ai_core", {
    title: panel._t("AI Core Endpunkt-Verbindung (Home Assistant -> Backend)", "AI Core Endpoint Connection (Home Assistant -> Backend)"),
    sub: panel._t(
      "Frei wählbarer Endpunkt für AI Core oder kompatible Server. Der Admin-API-Key bleibt ausschließlich serverseitig in Home Assistant.",
      "Configurable endpoint for AI Core or compatible backends. The Admin API Key stays strictly server-side in Home Assistant."
    ),
    wide: true,
    after: `
      <div class="row wrap" style="margin-top:12px;">
        <button class="btn ghost sm" data-act="core-test">${panel._t("Verbindung testen", "Test connection")}</button>
        ${panel._coreStatus?.wol_mac ? `<button class="btn mag sm" data-act="core-wol">${panel._t("Wake-on-LAN senden", "Send Wake-on-LAN")}</button>` : ""}
        ${panel._coreTestResult ? `<span class="chip ${panel._coreTestResult.ok ? "g" : "r"}">${esc(panel._coreTestResult.msg)}</span>` : ""}
      </div>`,
  });

  if (!panel._coreEnabled()) {
    return `<div class="cols">${connCard}
      <div class="card wide">
        <h2>${panel._t("AI Core ist deaktiviert", "AI Core is disabled")}</h2>
        <div class="sub">${panel._t(
          "Aktiviere oben „AI Core Verbindung aktivieren“, trage URL, Admin-API-Präfix (Standard /api/admin/v1) und deinen ADMIN_API_KEY ein und klicke unten auf Speichern.",
          "Enable 'Enable AI Core connection' above, enter your URL, Admin API prefix (default /api/admin/v1) and ADMIN_API_KEY, then click Save below."
        )}</div>
      </div>
    </div>`;
  }

  if (!panel._coreStatus?.online) {
    return `<div class="cols">${connCard}
      <div class="card wide">
        <h2>${panel._t("AI Core aktuell offline", "AI Core currently offline")}</h2>
        <div class="notice amber">${esc(panel._coreStatus?.error || panel._t("Server nicht erreichbar.", "Server unreachable."))}</div>
      </div>
    </div>`;
  }

  const subnav = `
    <div class="subtabs">
      <button class="subtab ${panel._coreSub === "config" ? "on" : ""}" data-coresub="config">${panel._t("Konfiguration", "Configuration")}</button>
      <button class="subtab ${panel._coreSub === "prompt" ? "on" : ""}" data-coresub="prompt">${panel._t("Archivar-Prompt", "Archiver Prompt")}</button>
      <button class="subtab ${panel._coreSub === "security" ? "on" : ""}" data-coresub="security">${panel._t("Secrets & API-Schutz", "Secrets & Security")}</button>
      <button class="subtab ${panel._coreSub === "logs" ? "on" : ""}" data-coresub="logs">${panel._t("Live-Logs", "Live Logs")}</button>
    </div>`;

  let body = `<div class="loading">${panel._t("Lade AI Core Daten…", "Loading AI Core data…")}</div>`;
  if (panel._coreSub === "config") body = viewAICoreConfig(panel);
  else if (panel._coreSub === "prompt") body = viewAICorePrompt(panel);
  else if (panel._coreSub === "security") body = viewAICoreSecurity(panel);
  else if (panel._coreSub === "logs") body = viewAICoreLogs(panel);

  return `<div class="cols">${connCard}</div>${subnav}${body}`;
}

export function viewAICoreConfig(panel) {
  const c = panel._coreConfig;
  if (!c) return `<div class="loading">${panel._t("Lade Konfiguration…", "Loading configuration…")}</div>`;
  const loadedSet = new Set(
    (panel._coreStatus?.data?.ollama?.loaded_models || []).map((m) => m.name)
  );
  const modelList = (panel._coreModels || []).filter(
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

  return `
    ${panel._coreRestartFields.length ? `<div class="notice amber">${panel._t("Gespeichert! Diese Felder werden erst nach Neustart des AI Core aktiv:", "Saved! These fields require an AI Core restart:")} <b>${esc(panel._coreRestartFields.join(", "))}</b></div>` : ""}
    <div class="cols" id="core-cfg-form">
      <div class="card">
        <h2>${panel._t("Ollama & Modelle", "Ollama & Models")}</h2>
        <div class="form-grid">
          <div class="fg full"><label>Ollama API URL</label><input id="cc-ollama_url" class="mono" value="${esc(c.ollama_url)}"></div>
          <div class="fg full">
            <label><span>${panel._t("Hauptmodell (Live-Wechsel)", "Primary model (live switch)")}</span></label>
            <div class="row">
              <select id="cc-model_name" class="mono">${modelOpts}</select>
              <button type="button" class="btn ghost sm" data-act="core-models-refresh" title="${panel._t("Ollama-Modelle neu einlesen", "Refresh Ollama models")}">↻</button>
            </div>
          </div>
          <div class="fg full">
            <label>
              <span>${panel._t("Embedding-Modell", "Embedding model")}</span>
              <span style="color:var(--amber); font-weight:400;"><input id="cc-unlock-embed" type="checkbox" style="width:auto; margin-right:4px;">${panel._t("Entsperren", "Unlock")}</span>
            </label>
            <input id="cc-embed_model" class="mono" value="${esc(c.embed_model)}" disabled>
          </div>
          <div class="fg full">
            <div class="trow">
              <div><div class="tt">${panel._t("VRAM-Warmup beim Start", "VRAM warmup on start")}</div><div class="td">${panel._t("Lädt das Hauptmodell beim Start direkt in die GPU", "Pre-loads the primary model into GPU VRAM at startup")}</div></div>
              <label class="switch"><input id="cc-warmup_on_start" type="checkbox" ${c.warmup_on_start ? "checked" : ""}><i></i></label>
            </div>
          </div>
        </div>
      </div>

      <div class="card">
        <h2>${panel._t("TTS-Proxy & HA-Bridge", "TTS Proxy & HA Bridge")}</h2>
        <div class="form-grid">
          <div class="fg full">
            <div class="trow">
              <div><div class="tt">${panel._t("TTS-Proxy aktiv", "TTS proxy enabled")}</div><div class="td">${panel._t("Leitet /v1/audio/speech an den lokalen TTS-Server weiter", "Forwards /v1/audio/speech to the local TTS server")}</div></div>
              <label class="switch mag"><input id="cc-qwen_tts_enabled" type="checkbox" ${c.qwen_tts_enabled ? "checked" : ""}><i></i></label>
            </div>
          </div>
          <div class="fg full"><label>${panel._t("TTS Ziel-URL", "TTS target URL")}</label><input id="cc-qwen_real_url" class="mono" value="${esc(c.qwen_real_url)}"></div>
          <div class="fg full">
            <div class="trow">
              <div><div class="tt">${panel._t("Home Assistant Sensor-Bridge", "Home Assistant sensor bridge")}</div><div class="td">${panel._t("Sendet Status, Memory & Inferenzzeiten an HA", "Pushes status, memory stats & inference times to HA")}</div></div>
              <label class="switch"><input id="cc-ha_enabled" type="checkbox" ${c.ha_enabled ? "checked" : ""}><i></i></label>
            </div>
          </div>
          <div class="fg full"><label>Home Assistant URL</label><input id="cc-ha_url" class="mono" value="${esc(c.ha_url)}"></div>
        </div>
      </div>

      <div class="card">
        <h2>${panel._t("Gedächtnis & Hybrid-Suche", "Memory & Hybrid Search")}</h2>
        <div class="form-grid">
          <div class="fg"><label>${panel._t("Halbwertszeit (Tage)", "Half-life (days)")}</label><input id="cc-half_life_days" type="number" step="0.5" value="${esc(c.half_life_days)}"></div>
          <div class="fg"><label>${panel._t("Top Tagebuch-Treffer", "Top diary hits")}</label><input id="cc-top_diary_hits" type="number" value="${esc(c.top_diary_hits)}"></div>
          <div class="fg"><label>${panel._t("Vektor-Gewichtung (0–1)", "Vector weight (0–1)")}</label><input id="cc-vector_weight" type="number" step="0.05" value="${esc(c.vector_weight)}"></div>
          <div class="fg"><label>${panel._t("BM25-Gewichtung (0–1)", "BM25 weight (0–1)")}</label><input id="cc-bm25_weight" type="number" step="0.05" value="${esc(c.bm25_weight)}"></div>
          <div class="fg"><label>${panel._t("Vektor-Pool Größe", "Vector pool size")}</label><input id="cc-vector_pool_size" type="number" value="${esc(c.vector_pool_size)}"></div>
          <div class="fg"><label>${panel._t("Kurzzeit-Kontext (Msgs)", "Short-term context (msgs)")}</label><input id="cc-recent_history_limit" type="number" value="${esc(c.recent_history_limit)}"></div>
          <div class="fg"><label>${panel._t("Graph max. pro Wort", "Graph max per word")}</label><input id="cc-graph_max_per_word" type="number" value="${esc(c.graph_max_per_word)}"></div>
          <div class="fg"><label>${panel._t("Graph max. gesamt", "Graph max total")}</label><input id="cc-graph_max_total" type="number" value="${esc(c.graph_max_total)}"></div>
          <div class="fg"><label>${panel._t("HA Buffer-Limit", "HA buffer limit")}</label><input id="cc-ha_buffer_limit" type="number" value="${esc(c.ha_buffer_limit)}"></div>
          <div class="fg"><label>${panel._t("SQLite Archiv-Limit", "SQLite archive limit")}</label><input id="cc-archive_retention_limit" type="number" value="${esc(c.archive_retention_limit)}"></div>
        </div>
      </div>

      <div class="card">
        <h2>${panel._t("Nachtwächter, Sprecher & Power", "Archiver, Speakers & Power")}</h2>
        <div class="form-grid">
          <div class="fg"><label>${panel._t("Tagebuch nach Inaktivität (s)", "Archive after idle (s)")}</label><input id="cc-idle_archive_seconds" type="number" value="${esc(c.idle_archive_seconds)}"></div>
          <div class="fg"><label>${panel._t("Prüfintervall (s)", "Check interval (s)")}</label><input id="cc-idle_check_interval" type="number" value="${esc(c.idle_check_interval)}"></div>
          <div class="fg"><label>${panel._t("Archivar LLM-Timeout (s)", "Archiver LLM timeout (s)")}</label><input id="cc-archiver_timeout_seconds" type="number" value="${esc(c.archiver_timeout_seconds)}"></div>
          <div class="fg">
            <label>${panel._t("Sleep-Modus", "Sleep mode")}</label>
            <select id="cc-sleep_mode">
              <option value="shutdown" ${c.sleep_mode === "shutdown" ? "selected" : ""}>shutdown (${panel._t("Herunterfahren", "Power off")})</option>
              <option value="hibernate" ${c.sleep_mode === "hibernate" ? "selected" : ""}>hibernate (${panel._t("Ruhezustand", "Hibernate")})</option>
              <option value="suspend" ${c.sleep_mode === "suspend" ? "selected" : ""}>suspend (${panel._t("Standby Session 0", "Standby")})</option>
            </select>
          </div>
          <div class="fg"><label>${panel._t("Hauptsprecher (Admin)", "Primary speaker (Admin)")}</label><input id="cc-primary_speaker" value="${esc(c.primary_speaker)}"></div>
          <div class="fg"><label>${panel._t("Gast-Sprecher", "Guest speaker")}</label><input id="cc-guest_speaker" value="${esc(c.guest_speaker)}"></div>
          <div class="fg full"><label>${panel._t("Flüchtige Präfixe (je Zeile / Komma)", "Ephemeral prefixes (per line / comma)")}</label><textarea id="cc-ephemeral_prefixes" style="min-height:54px;">${esc((c.ephemeral_prefixes || []).join("\n"))}</textarea></div>
        </div>
      </div>

      <div class="card wide">
        <h2>${panel._t("Server & Datenbank-Pfade (Neustart erforderlich)", "Server & Database Paths (restart required)")}</h2>
        <div class="form-grid">
          <div class="fg"><label>Bind-Host</label><input id="cc-server_host" class="mono" value="${esc(c.server_host)}"></div>
          <div class="fg"><label>${panel._t("Server-Port", "Server port")}</label><input id="cc-server_port" type="number" value="${esc(c.server_port)}"></div>
          <div class="fg"><label>${panel._t("ChromaDB Pfad", "ChromaDB path")}</label><input id="cc-chroma_path" class="mono" value="${esc(c.chroma_path)}"></div>
          <div class="fg"><label>ChromaDB Collection</label><input id="cc-chroma_collection" class="mono" value="${esc(c.chroma_collection)}"></div>
          <div class="fg"><label>${panel._t("KùzuDB Pfad", "KùzuDB path")}</label><input id="cc-kuzu_path" class="mono" value="${esc(c.kuzu_path)}"></div>
          <div class="fg"><label>${panel._t("SQLite Buffer-Datei", "SQLite buffer file")}</label><input id="cc-db_name" class="mono" value="${esc(c.db_name)}"></div>
        </div>
        <div class="row" style="justify-content:flex-end; margin-top:14px;">
          <button class="btn" data-act="core-cfg-save">${panel._t("AI Core Konfiguration live speichern", "Save AI Core configuration live")}</button>
        </div>
      </div>
    </div>`;
}

export function viewAICorePrompt(panel) {
  const c = panel._coreConfig;
  if (!c) return `<div class="loading">${panel._t("Lade Archivar-Prompt…", "Loading archiver prompt…")}</div>`;
  return `<div class="card">
    <h2>${panel._t("Archivar-Prompt (Tagebuch & Fakten-Extraktion)", "Archiver Prompt (Diary & Fact Extraction)")}</h2>
    <div class="sub">${panel._t(
      "Klicke auf einen Platzhalter zum Einfügen. Änderungen greifen sofort für den nächsten Archivar-Lauf.",
      "Click any placeholder to insert it. Changes apply immediately on the next archiver run."
    )}</div>
    <div class="chips" id="cc-prompt-chips" style="margin-bottom:10px;">${promptChipsHtml(c.archiver_prompt || "")}</div>
    <textarea id="cc-archiver_prompt" style="min-height:420px;">${esc(c.archiver_prompt || "")}</textarea>
    <div class="row wrap" style="justify-content:flex-end; margin-top:12px;">
      <button class="btn danger sm" data-act="core-prompt-reset">${panel._t("Auf Standard zurücksetzen", "Reset to default")}</button>
      <button class="btn" data-act="core-prompt-save">${panel._t("Prompt speichern", "Save prompt")}</button>
    </div>
  </div>`;
}

export function promptChipsHtml(text) {
  return PROMPT_PLACEHOLDERS.map((ph) => {
    const ok = text.includes(ph);
    return `<button type="button" class="chip ${ok ? "g" : "r"}" data-act="insert-ph" data-ph="${ph}">${ph} ${ok ? "✓" : "!"}</button>`;
  }).join("");
}

export function viewAICoreSecurity(panel) {
  const c = panel._coreConfig;
  const sec = panel._coreSecrets || {};
  if (!c) return `<div class="loading">${panel._t("Lade Sicherheitseinstellungen…", "Loading security settings…")}</div>`;
  const ha = sec.HA_TOKEN || {};
  const adm = sec.ADMIN_API_KEY || {};

  return `
    <div class="cols-3">
      <div class="card">
        <h2>${panel._t("Endpunkt-Schutz", "Endpoint Protection")}</h2>
        <div class="sub">${panel._t("Bearer-Schutz direkt auf AI Core umschalten.", "Toggle Bearer authentication per endpoint on AI Core.")}</div>
        <div class="list">
          ${[
            ["protect_sleep", "POST /sleep", panel._t("Herunterfahren / Standby absichern", "Protect shutdown / standby")],
            ["protect_wake", "POST /wake", panel._t("Aufwach-Signal absichern", "Protect wake signal")],
            ["protect_chat", "POST /v1/chat/completions", panel._t("Schützt auch /api/chat", "Also protects /api/chat")],
            ["protect_tts", "POST /v1/audio/speech", panel._t("TTS Proxy & /v1/voices", "TTS proxy & /v1/voices")],
            ["protect_models", "GET /v1/models & /api/tags", panel._t("Modell-Discovery absichern", "Protect model discovery")],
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
        <div class="sub">${panel._t(
          "Write-Only in .secrets.env. Bei Key-Rotation synchronisiert Home Assistant den neuen Key automatisch.",
          "Write-only in .secrets.env. Rotating the key automatically syncs it back into Home Assistant."
        )}</div>
        <div class="fg" style="margin-bottom:12px;">
          <label><span>HA_TOKEN</span><span class="mono" style="color:${ha.configured ? "var(--lime)" : "var(--amber)"}">${esc(ha.configured ? ha.masked : panel._t("nicht gesetzt", "not set"))}</span></label>
          <div class="row">
            <input id="cs-ha-token" type="password" placeholder="${panel._t("Neuen HA-Token setzen…", "Set new HA token…")}">
            <button class="btn sm" data-act="core-secret-set" data-key="HA_TOKEN">${panel._t("Setzen", "Set")}</button>
          </div>
        </div>
        <div class="fg" style="margin-bottom:12px;">
          <label><span>ADMIN_API_KEY</span><span class="mono" style="color:var(--cyan)">${esc(adm.configured ? adm.masked : panel._t("nicht gesetzt", "not set"))}</span></label>
          <div class="row">
            <input id="cs-admin-key" type="password" placeholder="${panel._t("Eigenen Key (min. 16 Zeichen)…", "Custom key (min. 16 chars)…")}">
            <button class="btn ghost sm" data-act="core-secret-set" data-key="ADMIN_API_KEY">${panel._t("Setzen", "Set")}</button>
          </div>
        </div>
        <button class="btn mag" style="width:100%;" data-act="core-secret-rotate">${panel._t("ADMIN_API_KEY rotieren (Auto-Sync)", "Rotate ADMIN_API_KEY (Auto-Sync)")}</button>
        ${panel._rotatedKey ? `<div class="notice cyan" style="margin-top:10px;"><b>${panel._t("Neuer Key (automatisch in HA gespeichert):", "New key (auto-synced to HA):")}</b><br><code class="mono" style="word-break:break-all;">${esc(panel._rotatedKey)}</code></div>` : ""}
      </div>

      <div class="card">
        <h2>${panel._t("Netzwerk, IP-Whitelist & CORS", "Network, IP Whitelist & CORS")}</h2>
        <div class="trow" style="margin-bottom:10px;">
          <div><div class="tt">${panel._t("IP-Whitelist aktiv", "IP whitelist enabled")}</div><div class="td">${panel._t("Blockiert fremde IPs auf AI Core", "Blocks unlisted IPs on AI Core")}</div></div>
          <label class="switch"><input id="cs-ip_whitelist_enabled" type="checkbox" ${c.ip_whitelist_enabled ? "checked" : ""}><i></i></label>
        </div>
        <div class="fg" style="margin-bottom:8px;"><label>${panel._t("Erlaubte IPs / Netze", "Allowed IPs / CIDRs")}</label><textarea id="cs-ip_whitelist" style="min-height:54px;">${esc((c.ip_whitelist || []).join("\n"))}</textarea></div>
        <div class="fg" style="margin-bottom:8px;"><label>${panel._t("Vertraute Proxys", "Trusted proxies")}</label><textarea id="cs-trusted_proxies" style="min-height:48px;">${esc((c.trusted_proxies || []).join("\n"))}</textarea></div>
        <div class="fg" style="margin-bottom:12px;"><label>CORS Allowed Origins</label><textarea id="cs-allowed_origins" style="min-height:48px;">${esc((c.allowed_origins || []).join("\n"))}</textarea></div>
        <button class="btn" style="width:100%;" data-act="core-sec-save">${panel._t("Sicherheit & Schutz speichern", "Save security settings")}</button>
      </div>
    </div>

    <div class="card">
      <div class="row wrap" style="justify-content:space-between; margin-bottom:8px;">
        <h2 style="margin:0; flex:1;">AI Core Manifest</h2>
        <button class="btn ghost sm" data-act="core-manifest">${panel._t("Manifest abrufen", "Fetch manifest")}</button>
      </div>
      ${panel._coreManifest ? `<pre class="manifest">${esc(JSON.stringify(panel._coreManifest, null, 2))}</pre>` : `<div class="small">${panel._t("Klicke auf „Manifest abrufen“, um die Capabilities deines AI-Core-Endpunkts anzuzeigen.", "Click 'Fetch manifest' to inspect your AI Core endpoint capabilities.")}</div>`}
    </div>`;
}

export function viewAICoreLogs(panel) {
  return `<div class="card">
    <div class="row wrap" style="justify-content:space-between; margin-bottom:10px;">
      <h2 style="margin:0; flex:1;">${panel._t("AI Core Live-Protokoll", "AI Core Live Logs")}</h2>
      <select id="cc-log-level" style="width:auto;">
        <option value="ALL" ${panel._logLevel === "ALL" ? "selected" : ""}>${panel._t("Alle Level", "All levels")}</option>
        <option value="INFO" ${panel._logLevel === "INFO" ? "selected" : ""}>INFO</option>
        <option value="WARN" ${panel._logLevel === "WARN" ? "selected" : ""}>WARN</option>
        <option value="ERROR" ${panel._logLevel === "ERROR" ? "selected" : ""}>ERROR</option>
      </select>
      <input id="cc-log-search" type="search" placeholder="${panel._t("Logs filtern…", "Filter logs…")}" value="${esc(panel._logFilter)}" style="width:200px;">
      <button class="btn ghost sm" data-act="core-logs-refresh">${panel._t("Aktualisieren", "Refresh")}</button>
    </div>
    <div class="logbox" id="cc-log-box">${coreLogsHtml(panel)}</div>
  </div>`;
}

export function coreLogsHtml(panel) {
  const q = panel._logFilter.trim().toLowerCase();
  const list = (panel._coreLogs || []).filter((e) => {
    if (panel._logLevel !== "ALL" && e.level !== panel._logLevel) return false;
    if (q && !`${e.tag} ${e.message} ${e.ts}`.toLowerCase().includes(q)) return false;
    return true;
  });
  if (!list.length) return `<div class="empty">${panel._t("Keine passenden Log-Einträge.", "No matching log entries.")}</div>`;
  return list
    .map(
      (e) => `<div class="lline ${esc(e.level)}">
        <span class="ts">${esc(e.ts)}</span>
        <span class="tg">[${esc(e.tag)}]</span>
        <span class="mg">${esc(e.message)}</span>
      </div>`
    )
    .join("");
}

export function renderCoreLogsOnly(panel) {
  const box = panel.shadowRoot.getElementById("cc-log-box");
  if (!box) return;
  box.innerHTML = coreLogsHtml(panel);
  box.scrollTop = box.scrollHeight;
}

// ── AI Core Memory Views ───────────────────────────────────────────────────

export function viewCoreMemory(panel) {
  if (!panel._coreStatus?.online) {
    return `<div class="card"><h2>AI Core offline</h2><div class="notice amber">${esc(panel._coreStatus?.error || panel._t("AI Core ist nicht erreichbar.", "AI Core is unreachable."))}</div></div>`;
  }

  const countText =
    panel._coreMemData === null
      ? panel._t("Lade…", "Loading…")
      : `${panel._coreMemData.total || 0} ${panel._t("Einträge", "entries")}`;

  return `
    <div class="card">
      <div class="row wrap" style="justify-content:space-between; margin-bottom:10px;">
        <input id="cm-search" type="search" placeholder="${panel._t("Durchsuchen…", "Search…")}" value="${esc(panel._coreMemSearch)}" style="flex:1; min-width:200px;">
        ${panel._memSub === "core_buffer" ? `
          <select id="cm-buf-filter" style="width:auto;">
            <option value="all" ${panel._coreBufFilter === "all" ? "selected" : ""}>${panel._t("Alle Nachrichten", "All messages")}</option>
            <option value="0" ${panel._coreBufFilter === "0" ? "selected" : ""}>${panel._t("Nur offene (🕒)", "Pending only (🕒)")}</option>
            <option value="1" ${panel._coreBufFilter === "1" ? "selected" : ""}>${panel._t("Nur archivierte (✅)", "Archived only (✅)")}</option>
          </select>` : ""}
        <span class="chip" id="cm-count">${countText}</span>
        <button class="btn ghost sm" data-act="cm-refresh">${panel._t("Aktualisieren", "Refresh")}</button>
      </div>

      ${panel._memSub === "core_graph" ? `
        <div class="row wrap" style="margin-bottom:10px;">
          <input id="cm-g-subj" placeholder="${panel._t("Subjekt (z. B. Alex)", "Subject (e.g. Alex)")}" style="flex:1; min-width:130px;">
          <input id="cm-g-rel" placeholder="${panel._t("Beziehung (z. B. MAG_MUSIK)", "Relationship (e.g. LIKES_MUSIC)")}" style="flex:1; min-width:150px;">
          <input id="cm-g-obj" placeholder="${panel._t("Objekt (z. B. Techno)", "Object (e.g. Techno)")}" style="flex:1; min-width:150px;">
          <button class="btn sm" data-act="cm-g-add">${panel._t("Fakt hinzufügen", "Add fact")}</button>
        </div>` : ""}

      <div id="cm-list" class="list scroll-list">${coreMemListHtml(panel)}</div>
    </div>`;
}

export function coreMemListHtml(panel) {
  if (panel._coreMemError) {
    return `<div class="notice red">${panel._t("Fehler beim Laden", "Failed to load")}: ${esc(panel._coreMemError)}</div>`;
  }
  if (panel._coreMemData === null) {
    return `<div class="loading">${panel._t("Lade Einträge…", "Loading entries…")}</div>`;
  }
  const items = panel._coreMemData.items || [];
  if (!items.length) return `<div class="empty">${panel._t("Keine Einträge gefunden.", "No entries found.")}</div>`;

  if (panel._memSub === "core_buffer") {
    return items
      .map(
        (m) => `<div class="item"><div class="grow"><div class="t"><span class="chip ${m.archived ? "g" : "a"}">${m.archived ? panel._t("✅ Archiviert", "✅ Archived") : panel._t("🕒 Offen", "🕒 Pending")}</span><b style="color:var(--text);">${esc(m.speaker)}</b><span>#${esc(m.id)} · ${esc(m.timestamp || "")}</span></div><div class="msg">${esc(m.content)}</div></div><div class="row"><button class="btn ghost sm" data-act="cm-buf-tog" data-id="${esc(m.id)}">${m.archived ? panel._t("Öffnen", "Reopen") : panel._t("Archivieren", "Archive")}</button><button class="btn danger sm" data-act="cm-buf-del" data-id="${esc(m.id)}">${panel._t("Löschen", "Delete")}</button></div></div>`
      )
      .join("");
  }

  if (panel._memSub === "core_diary") {
    return items
      .map((d) => {
        const docId = d.id != null ? String(d.id) : "";
        const docText = d.document ?? d.text ?? "";
        return `<div class="item"><div class="grow"><div class="t"><span>${esc(d.timestamp || panel._t("ohne Zeitstempel", "no timestamp"))}</span>${docId ? `<span>· ID ${esc(docId.slice(0, 10))}</span>` : ""}</div><div class="msg">${esc(docText || panel._t("(leerer Eintrag)", "(empty entry)"))}</div></div>${docId ? `<button class="btn danger sm" data-act="cm-diary-del" data-id="${esc(docId)}">${panel._t("Löschen", "Delete")}</button>` : ""}</div>`;
      })
      .join("");
  }

  return items
    .map(
      (f) => `<div class="triplet"><div class="tflow"><span class="tnode">${esc(f.subject)}</span><span class="trel">${esc(f.relationship)}</span><span class="tnode">${esc(f.object)}</span></div><button class="btn danger sm" data-act="cm-g-del" data-subj="${esc(f.subject)}" data-rel="${esc(f.relationship)}" data-obj="${esc(f.object)}">${panel._t("Löschen", "Delete")}</button></div>`
    )
    .join("");
}

export function renderCoreMemListOnly(panel) {
  const list = panel.shadowRoot.getElementById("cm-list");
  const cnt = panel.shadowRoot.getElementById("cm-count");
  if (cnt) {
    cnt.textContent =
      panel._coreMemData === null
        ? panel._t("Lade…", "Loading…")
        : `${panel._coreMemData.total || 0} ${panel._t("Einträge", "entries")}`;
  }
  if (list) list.innerHTML = coreMemListHtml(panel);
}

// ── AI Core Click Action Dispatcher ────────────────────────────────────────

export async function handleCoreAction(panel, act, t) {
  if (act === "core-test") {
    const url = value(panel, "ai_core", "ai_core_url") || "";
    const api_prefix = value(panel, "ai_core", "ai_core_api_prefix") || "/api/admin/v1";
    const api_key = panel._edits.ai_core?.ai_core_api_key;
    panel._toast(panel._t("Teste AI Core Verbindung…", "Testing AI Core connection…"));
    try {
      const r = await panel._ws("ai_plugin/core/test", {
        url,
        api_prefix,
        ...(api_key ? { api_key } : {}),
      });
      panel._coreTestResult = r.ok
        ? { ok: true, msg: `${panel._t("Verbunden", "Connected")}: ${r.manifest?.display_name || r.manifest?.service || "AI Core"} v${r.manifest?.version || "?"}` }
        : { ok: false, msg: r.error || panel._t("Fehlgeschlagen", "Failed") };
    } catch (err) {
      panel._coreTestResult = { ok: false, msg: err.message || String(err) };
    }
    panel._renderMain();
    return true;
  }

  if (act === "core-wol") {
    try {
      const r = await panel._ws("ai_plugin/core/wol");
      panel._toast(panel._t(`Wake-on-LAN Paket an ${r.mac} gesendet!`, `Wake-on-LAN packet sent to ${r.mac}!`));
    } catch (err) {
      panel._toast(err.message || String(err), true);
    }
    return true;
  }

  if (act === "core-load") {
    panel._toast(panel._t("Lade Modell in den VRAM…", "Loading model into VRAM…"));
    try {
      const r = await panel._ws("ai_plugin/core/ollama/load");
      panel._toast(panel._t(`Modell ${r.model} im VRAM geladen!`, `Model ${r.model} loaded into VRAM!`));
      await loadCoreStatus(panel);
      panel._renderMain();
      panel._renderHeaderStatus();
    } catch (err) {
      panel._toast(err.message || String(err), true);
    }
    return true;
  }

  if (act === "core-unload") {
    try {
      const r = await panel._ws("ai_plugin/core/ollama/unload");
      panel._toast(panel._t(`Modell ${r.model} aus dem VRAM entladen.`, `Model ${r.model} unloaded from VRAM.`));
      await loadCoreStatus(panel);
      panel._renderMain();
      panel._renderHeaderStatus();
    } catch (err) {
      panel._toast(err.message || String(err), true);
    }
    return true;
  }

  if (act === "core-action") {
    const action = t.dataset.action;
    if (action === "archive-now") panel._toast(panel._t("Starte Tagebuch-Archivar…", "Starting diary archiver…"));
    try {
      const r = await panel._ws("ai_plugin/core/action", { action });
      if (action === "archive-now") {
        panel._toast(
          r.status === "nothing_to_archive"
            ? panel._t("Alles aktuell — keine offenen Buffer-Nachrichten.", "Up to date — no pending buffer messages.")
            : panel._t(`Archiviert: ${r.processed || 0} Nachrichten (${r.facts_saved || 0} Fakten).`, `Archived: ${r.processed || 0} messages (${r.facts_saved || 0} facts).`)
        );
      } else if (action === "push-ha") {
        panel._toast(
          r.ok
            ? panel._t("HA-Sensoren synchronisiert.", "HA sensors synced.")
            : `${panel._t("HA-Sync Hinweis", "HA sync warning")}: ${r.error || panel._t("Token prüfen", "check token")}`,
          !r.ok
        );
      } else {
        panel._toast(panel._t("Aktion ausgeführt.", "Action completed."));
      }
      await loadCoreStatus(panel);
      panel._renderMain();
    } catch (err) {
      panel._toast(err.message || String(err), true);
    }
    return true;
  }

  if (act === "core-sleep") {
    const mode = panel._coreStatus?.data?.security?.sleep_mode || "shutdown";
    const ok = await panel._confirm(
      panel._t("AI Core schlafen legen?", "Put AI Core to sleep?"),
      panel._t(
        `Offene Nachrichten werden erst archiviert, danach führt der Server "${mode}" aus.`,
        `Pending messages will be archived first, then the host executes "${mode}".`
      ),
      panel._t("Schlafen legen", "Sleep now"),
      true
    );
    if (!ok) return true;
    try {
      await panel._ws("ai_plugin/core/action", { action: "sleep" });
      panel._toast(panel._t(`Sleep (${mode}) ausgelöst.`, `Sleep (${mode}) triggered.`));
    } catch (err) {
      panel._toast(err.message || String(err), true);
    }
    return true;
  }

  if (act === "core-cfg-save") {
    const g = (id) => panel.shadowRoot.getElementById(`cc-${id}`);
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
      primary_speaker: g("primary_speaker").value.trim(),
      guest_speaker: g("guest_speaker").value.trim(),
      ephemeral_prefixes: parseList(g("ephemeral_prefixes").value),
      server_host: g("server_host").value.trim(),
      server_port: parseInt(g("server_port").value, 10),
      chroma_path: g("chroma_path").value.trim(),
      chroma_collection: g("chroma_collection").value.trim(),
      kuzu_path: g("kuzu_path").value.trim(),
      db_name: g("db_name").value.trim(),
    };
    if (g("unlock-embed")?.checked) {
      patch.embed_model = g("embed_model").value.trim();
    }
    try {
      const r = await panel._ws("ai_plugin/core/config/save", { patch });
      panel._coreConfig = r.config;
      panel._coreRestartFields = r.restart_required || [];
      panel._toast(
        panel._coreRestartFields.length
          ? panel._t("Gespeichert (Neustart für Pfad/Port erforderlich).", "Saved (restart required for path/port changes).")
          : panel._t("AI Core Konfiguration live übernommen!", "AI Core configuration applied live!")
      );
      panel._renderMain();
    } catch (err) {
      panel._toast(err.message || String(err), true);
    }
    return true;
  }

  if (act === "insert-ph") {
    const ta = panel.shadowRoot.getElementById("cc-archiver_prompt");
    if (!ta) return true;
    const ph = t.dataset.ph;
    const start = ta.selectionStart ?? ta.value.length;
    const end = ta.selectionEnd ?? ta.value.length;
    ta.value = ta.value.slice(0, start) + ph + ta.value.slice(end);
    ta.focus();
    ta.selectionStart = ta.selectionEnd = start + ph.length;
    const chips = panel.shadowRoot.getElementById("cc-prompt-chips");
    if (chips) chips.innerHTML = promptChipsHtml(ta.value);
    return true;
  }

  if (act === "core-prompt-save") {
    const ta = panel.shadowRoot.getElementById("cc-archiver_prompt");
    try {
      const r = await panel._ws("ai_plugin/core/config/save", {
        patch: { archiver_prompt: ta ? ta.value : "" },
      });
      panel._coreConfig = r.config;
      panel._toast(panel._t("Archivar-Prompt gespeichert!", "Archiver prompt saved!"));
    } catch (err) {
      panel._toast(err.message || String(err), true);
    }
    return true;
  }

  if (act === "core-prompt-reset") {
    const ok = await panel._confirm(
      panel._t("Archivar-Prompt zurücksetzen?", "Reset archiver prompt?"),
      panel._t("Der aktuelle Prompt wird durch die Standard-Vorlage ersetzt.", "The current prompt will be replaced with the default template."),
      panel._t("Zurücksetzen", "Reset"),
      true
    );
    if (!ok) return true;
    try {
      const r = await panel._ws("ai_plugin/core/prompt/reset");
      if (panel._coreConfig) panel._coreConfig.archiver_prompt = r.archiver_prompt;
      panel._toast(panel._t("Archivar-Prompt zurückgesetzt.", "Archiver prompt reset."));
      panel._renderMain();
    } catch (err) {
      panel._toast(err.message || String(err), true);
    }
    return true;
  }

  if (act === "core-sec-save") {
    const g = (id) => panel.shadowRoot.getElementById(`cs-${id}`);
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
      const r = await panel._ws("ai_plugin/core/config/save", { patch });
      panel._coreConfig = r.config;
      panel._toast(panel._t("Sicherheitseinstellungen auf AI Core aktualisiert!", "AI Core security settings updated!"));
    } catch (err) {
      panel._toast(err.message || String(err), true);
    }
    return true;
  }

  if (act === "core-secret-set") {
    const key = t.dataset.key;
    const inp = panel.shadowRoot.getElementById(key === "HA_TOKEN" ? "cs-ha-token" : "cs-admin-key");
    const val = (inp?.value || "").trim();
    if (key === "ADMIN_API_KEY" && val.length < 16) {
      panel._toast(panel._t("ADMIN_API_KEY muss mindestens 16 Zeichen lang sein.", "ADMIN_API_KEY must be at least 16 characters."), true);
      return true;
    }
    try {
      const r = await panel._ws("ai_plugin/core/secrets/set", { key, value: val });
      panel._coreSecrets = r.secrets || panel._coreSecrets;
      if (inp) inp.value = "";
      panel._toast(
        r.ha_synced
          ? panel._t(`${key} aktualisiert & automatisch in HA synchronisiert!`, `${key} updated & auto-synced to HA!`)
          : panel._t(`${key} gespeichert!`, `${key} saved!`)
      );
      panel._renderMain();
    } catch (err) {
      panel._toast(err.message || String(err), true);
    }
    return true;
  }

  if (act === "core-secret-rotate") {
    const ok = await panel._confirm(
      panel._t("ADMIN_API_KEY rotieren?", "Rotate ADMIN_API_KEY?"),
      panel._t(
        "Erzeugt einen neuen Key auf AI Core und übernimmt ihn automatisch in Home Assistant. Andere direkte Clients müssen den neuen Key eintragen.",
        "Generates a new key on AI Core and automatically syncs it to Home Assistant. Other direct clients will need the new key."
      ),
      panel._t("Jetzt rotieren", "Rotate now"),
      true
    );
    if (!ok) return true;
    try {
      const r = await panel._ws("ai_plugin/core/secrets/rotate");
      panel._coreSecrets = r.secrets || panel._coreSecrets;
      panel._rotatedKey = r.new_api_key || null;
      panel._toast(panel._t("Neuer ADMIN_API_KEY generiert & in HA gespeichert!", "New ADMIN_API_KEY generated & saved to HA!"));
      panel._renderMain();
    } catch (err) {
      panel._toast(err.message || String(err), true);
    }
    return true;
  }

  if (act === "core-manifest") {
    try {
      panel._coreManifest = await panel._ws("ai_plugin/core/manifest");
      panel._renderMain();
    } catch (err) {
      panel._toast(err.message || String(err), true);
    }
    return true;
  }

  if (act === "core-logs-refresh") {
    await loadCoreDetails(panel);
    return true;
  }

  if (act === "core-models-refresh") {
    try {
      const r = await panel._ws("ai_plugin/core/ollama/models");
      panel._coreModels = r.installed || [];
      panel._toast(
        r.reachable === false
          ? panel._t("Ollama aktuell nicht erreichbar — Fallback aktiv.", "Ollama unreachable — fallback active.")
          : panel._t(`${panel._coreModels.length} Modelle aus Ollama geladen.`, `Loaded ${panel._coreModels.length} models from Ollama.`),
        r.reachable === false
      );
      panel._renderMain();
    } catch (err) {
      panel._toast(err.message || String(err), true);
    }
    return true;
  }

  // ── AI Core Memory CRUD ────────────────────────────────────────────────
  if (act === "cm-refresh") {
    panel._coreMemData = null;
    panel._coreMemError = null;
    renderCoreMemListOnly(panel);
    await loadCoreMemory(panel, true);
    return true;
  }

  if (act === "cm-buf-tog") {
    try {
      await panel._ws("ai_plugin/core/memory/buffer/toggle", { msg_id: +t.dataset.id });
      await loadCoreMemory(panel, true);
    } catch (err) {
      panel._toast(err.message || String(err), true);
    }
    return true;
  }

  if (act === "cm-buf-del") {
    const ok = await panel._confirm(
      panel._t("Nachricht löschen?", "Delete message?"),
      panel._t(`Buffer-Eintrag #${t.dataset.id} dauerhaft aus SQLite entfernen?`, `Permanently delete buffer entry #${t.dataset.id} from SQLite?`),
      panel._t("Löschen", "Delete"),
      true
    );
    if (!ok) return true;
    try {
      await panel._ws("ai_plugin/core/memory/buffer/delete", { msg_id: +t.dataset.id });
      panel._toast(panel._t("Nachricht gelöscht.", "Message deleted."));
      await loadCoreMemory(panel, true);
    } catch (err) {
      panel._toast(err.message || String(err), true);
    }
    return true;
  }

  if (act === "cm-diary-del") {
    const ok = await panel._confirm(
      panel._t("Tagebucheintrag löschen?", "Delete diary entry?"),
      panel._t("Eintrag dauerhaft aus ChromaDB entfernen?", "Permanently remove this entry from ChromaDB?"),
      panel._t("Löschen", "Delete"),
      true
    );
    if (!ok) return true;
    try {
      await panel._ws("ai_plugin/core/memory/diary/delete", { doc_id: t.dataset.id });
      panel._toast(panel._t("Tagebucheintrag gelöscht.", "Diary entry deleted."));
      await loadCoreMemory(panel, true);
    } catch (err) {
      panel._toast(err.message || String(err), true);
    }
    return true;
  }

  if (act === "cm-g-add") {
    const subject = (panel.shadowRoot.getElementById("cm-g-subj")?.value || "").trim();
    const relationship = (panel.shadowRoot.getElementById("cm-g-rel")?.value || "").trim();
    const object = (panel.shadowRoot.getElementById("cm-g-obj")?.value || "").trim();
    if (!subject || !relationship || !object) {
      panel._toast(panel._t("Bitte Subjekt, Beziehung und Objekt ausfüllen.", "Please fill in subject, relationship, and object."), true);
      return true;
    }
    try {
      await panel._ws("ai_plugin/core/memory/graph/add", { subject, relationship, object });
      panel.shadowRoot.getElementById("cm-g-subj").value = "";
      panel.shadowRoot.getElementById("cm-g-rel").value = "";
      panel.shadowRoot.getElementById("cm-g-obj").value = "";
      panel._toast(panel._t("Graph-Fakt gespeichert.", "Graph fact saved."));
      await loadCoreMemory(panel, true);
    } catch (err) {
      panel._toast(err.message || String(err), true);
    }
    return true;
  }

  if (act === "cm-g-del") {
    const { subj, rel, obj } = t.dataset;
    const ok = await panel._confirm(
      panel._t("Graph-Fakt löschen?", "Delete graph fact?"),
      panel._t(`"${subj} —[${rel}]→ ${obj}" wirklich entfernen?`, `Remove "${subj} —[${rel}]→ ${obj}"?`),
      panel._t("Löschen", "Delete"),
      true
    );
    if (!ok) return true;
    try {
      await panel._ws("ai_plugin/core/memory/graph/delete", { subject: subj, relationship: rel, object: obj });
      panel._toast(panel._t("Graph-Fakt gelöscht.", "Graph fact deleted."));
      await loadCoreMemory(panel, true);
    } catch (err) {
      panel._toast(err.message || String(err), true);
    }
    return true;
  }

  return false;
}