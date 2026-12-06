/*
 * AI Studio — Main Dashboard & Plugin Configuration Views
 */

import { esc, ago, when, dateTime } from "./utils.js";
import { sectionCard, fieldLabel } from "./forms.js";
import { renderCoreQuickCard, viewCoreMemory } from "./aicore.js";

// ── VIEW 1: STUDIO (Overview) ──────────────────────────────────────────────

export function viewStudio(panel) {
  const s = panel._status;
  const isDe = panel._isDe();
  if (!s) return `<div class="loading">${panel._t("Lade Telemetrie…", "Loading telemetry…")}</div>`;
  if (s.error) return `<div class="card"><h2>${panel._t("Kein Link", "No link")}</h2><div class="sub">${esc(s.error)}</div></div>`;

  const [cls, text] = panel._health();
  const a = s.activity || {};
  const c = a.counts || {};
  const h = s.health || {};
  const sg = a.safeguards || {};
  const sgTotal = Object.values(sg).reduce((x, y) => x + y, 0);
  const tools = a.tools || {};
  const tmax = Math.max(1, ...Object.values(tools));
  const smax = Math.max(1, ...Object.values(sg));
  const featuresOff = new Set(s.features_off || []);

  const ol = h.ollama;
  let memLine = "";
  if (ol) {
    if (ol.loaded) {
      const until = ol.until ? new Date(ol.until) : null;
      const keep =
        !until || until.getFullYear() > 2100
          ? panel._t("dauerhaft geladen", "kept loaded")
          : `${panel._t("entlädt um", "unloads at")} ${until.toLocaleTimeString(isDe ? "de-DE" : undefined, { hour: "2-digit", minute: "2-digit" })}`;
      memLine = `${esc(ol.size_gb ?? "?")} GB · ${ol.gpu_pct != null ? `${esc(ol.gpu_pct)}% GPU` : "GPU"}${ol.context ? ` · ${panel._t("Kontext", "context")} ${esc(ol.context)}` : ""} · ${esc(keep)}`;
    } else {
      memLine = `<span style="color:var(--amber)">${panel._t("kalt (nicht im VRAM geladen)", "cold (not loaded in VRAM)")}</span>`;
    }
  }

  const lat = (h.history || []).map((x) => (x.ok ? x.ms : null));
  const replies = (a.turns || []).filter((t) => t.kind === "answered").map((t) => t.seconds).reverse();

  const turns = (a.turns || [])
    .map((t) => {
      const kind = t.kind || "answered";
      return `<div class="turn ${esc(kind)}">
        <div class="meta">
          <span>${esc(ago(t.time, isDe))}</span>
          ${t.device_name ? `<span class="chip v">${esc(t.device_name)}</span>` : ""}
          <span>${esc(t.seconds)}s</span>
          ${kind !== "answered" ? `<span class="chip ${kind === "error" ? "r" : kind === "offline" ? "a" : kind === "automation" ? "g" : "x"}">${esc(kind)}</span>` : ""}
          ${(t.tools || []).map((x) => `<span class="chip">${esc(x)}</span>`).join("")}
          ${(t.safeguards || []).map((x) => `<span class="chip a">⚠ ${esc(x)}</span>`).join("")}
        </div>
        <div class="q">${esc(t.text)}</div>
        ${t.reply ? `<div class="a">${esc(t.reply)}</div>` : ""}
      </div>`;
    })
    .join("");

  return `
    <div class="cols">
      <div class="card">
        <h2>Model Link</h2>
        <div class="linkhead">
          <span class="dot ${cls}"></span>
          <b>${esc(text)}</b>
          ${h.reachable ? `<span class="small">${esc(h.ms)} ms</span>` : ""}
          <div class="hspace"></div>
          <button class="btn ghost sm" data-act="recheck">${panel._t("Jetzt prüfen", "Check now")}</button>
          <button class="btn ghost sm" data-act="reload">${panel._t("Plugin neu laden", "Reload plugin")}</button>
        </div>
        <div class="big">${esc(s.model || panel._t("kein Modell", "no model"))}</div>
        <div class="linkgrid">
          <dl class="kv">
            <dt>Server</dt><dd>${esc(s.server || "-")}</dd>
            ${h.reachable
              ? `<dt>${panel._t("Modelle", "Models")}</dt><dd>${esc(h.models)} ${panel._t("verfügbar", "available")}${h.model_listed === false ? ` · <span style="color:var(--amber)">${panel._t("nicht gelistet", "not listed")}</span>` : ""}</dd>`
              : `<dt>${panel._t("Fehler", "Error")}</dt><dd style="color:var(--red)">${esc(h.error || panel._t("nicht erreichbar", "unreachable"))}</dd>`}
            ${memLine ? `<dt>VRAM</dt><dd>${memLine}</dd>` : ""}
            <dt>${panel._t("Läuft seit", "Running since")}</dt><dd>${esc(dateTime(a.started))}</dd>
            ${a.last_error ? `<dt>${panel._t("Letzter Fehler", "Last error")}</dt><dd style="color:var(--red)">${esc(a.last_error)}</dd>` : ""}
          </dl>
          <div class="sparks">
            ${renderSpark(panel, lat, panel._t("Server-Latenz", "Server latency"), "ms", (h.history || []).length)}
            ${renderSpark(panel, replies, panel._t("Antwortzeit (Turns)", "Reply time (turns)"), "s", replies.length)}
          </div>
        </div>
      </div>

      ${renderCoreQuickCard(panel)}
    </div>

    <div class="tiles">
      <div class="tile c"><b>${c.turns || 0}</b><span>Turns</span></div>
      <div class="tile"><b>${a.avg_seconds != null ? `${a.avg_seconds}s` : "–"}</b><span>${panel._t("Ø Antwortzeit", "Avg reply")}</span></div>
      <div class="tile a"><b>${sgTotal}</b><span>Safeguards</span></div>
      <div class="tile m"><b>${c.offline || 0}</b><span>${panel._t("Assist Fallbacks", "Assist handoffs")}</span></div>
      <div class="tile"><b>${c.echo || 0}</b><span>${panel._t("Echos gefiltert", "Echoes dropped")}</span></div>
      <div class="tile"><b>${s.tools_builtin}+${s.mcp.tools}</b><span>Tools HA+MCP</span></div>
      <div class="tile"><b>${s.mcp.connected}/${s.mcp.total}</b><span>${panel._t("MCP Aktiv", "MCP linked")}</span></div>
      <div class="tile m"><b>${s.voice.enabled ? s.voice.people : panel._t("aus", "off")}</b><span>${panel._t("Stimmen", "Voices")}</span></div>
      <div class="tile"><b>${s.diary_notes}</b><span>${panel._t("Plugin Tagebuch", "Plugin diary")}</span></div>
      <div class="tile"><b>${s.scheduled}</b><span>${panel._t("Geplant", "Scheduled")}</span></div>
    </div>

    <div class="cols">
      <div class="card">
        <h2>${panel._t("Tool-Nutzung", "Tool usage")}</h2>
        <div class="sub">${panel._t("Seit dem letzten Neustart.", "Since the last start.")}</div>
        ${Object.keys(tools).length
          ? `<div class="bars">${Object.entries(tools).map(([k, v]) => `<div class="bar"><em>${esc(k)}</em><div class="track"><div class="fill" style="width:${(v / tmax) * 100}%"></div></div><span>${v}</span></div>`).join("")}</div>`
          : `<div class="empty">${panel._t("Noch keine Tools genutzt", "No tools used yet")}</div>`}
      </div>
      <div class="card">
        <h2>Safeguards &amp; Features</h2>
        <div class="sub">${panel._t("Korrekturen seit dem letzten Neustart.", "Checks that changed a reply since the last start.")}</div>
        ${sgTotal
          ? `<div class="bars">${Object.entries(sg).map(([k, v]) => `<div class="bar amber"><em>${esc(k)}</em><div class="track"><div class="fill" style="width:${(v / smax) * 100}%"></div></div><span>${v}</span></div>`).join("")}</div>`
          : `<div class="empty">${panel._t("Keine Eingriffe", "None fired")}</div>`}
        <h2 style="margin-top:16px">${panel._t("Eingebaute Features", "Built-in features")}</h2>
        <div class="chips">${(s.features || []).map((f) => `<span class="chip ${featuresOff.has(f) ? "x" : "g"}">${featuresOff.has(f) ? "○" : "●"} ${esc(fieldLabel(panel, "tools", f))}</span>`).join("")}</div>
      </div>
    </div>

    <div class="card">
      <h2>${panel._t("Live-Feed", "Live feed")}</h2>
      <div class="sub">${panel._t(
        `Die letzten ${a.turns ? a.turns.length : 0} Turns im RAM (aktualisiert alle 5 Sekunden).`,
        `Last ${a.turns ? a.turns.length : 0} turns in memory (updates every 5 seconds).`
      )}</div>
      <div class="feed">${turns || `<div class="empty">${panel._t("Warte auf den ersten Turn…", "Waiting for the first turn…")}</div>`}</div>
    </div>`;
}

export function renderSpark(panel, values, title, unit, count) {
  const pts = values.filter((v) => v != null);
  if (pts.length < 2) {
    return `<div class="spark"><div class="spark-t">${esc(title)}</div><div class="small">${count ? panel._t("sammle Daten…", "collecting…") : panel._t("noch keine Daten", "no data yet")}</div></div>`;
  }
  const W = 280, H = 48, max = Math.max(...pts) || 1, n = values.length;
  const x = (i) => (n === 1 ? W / 2 : (i * W) / (n - 1));
  const y = (v) => H - 4 - (v / max) * (H - 10);
  const line = values.map((v, i) => (v == null ? null : `${x(i).toFixed(1)},${y(v).toFixed(1)}`)).filter(Boolean).join(" ");
  const fails = values.map((v, i) => (v == null ? `<circle cx="${x(i).toFixed(1)}" cy="${H - 3}" r="2.5" fill="var(--red)"/>` : "")).join("");
  const last = pts[pts.length - 1];
  const avg = pts.reduce((p, q) => p + q, 0) / pts.length;
  const fmt = (v) => (unit === "ms" ? Math.round(v) : Math.round(v * 10) / 10);
  return `<div class="spark"><div class="spark-t">${esc(title)}<span>${panel._t("jetzt", "now")} ${fmt(last)} ${unit} · ${panel._t("Ø", "avg")} ${fmt(avg)} · max ${fmt(max)}</span></div>
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><polyline points="${line}" fill="none" stroke="var(--cyan)" stroke-width="1.6" vector-effect="non-scaling-stroke"/>${fails}</svg></div>`;
}

// ── VIEW 3: MODEL ──────────────────────────────────────────────────────────

export function viewModel(panel) {
  return `<div class="cols">
    ${sectionCard(panel, "provider", {
      title: panel._t("Modell-Server (Provider)", "Model server (Provider)"),
      sub: panel._t(
        "OpenAI-kompatibler Endpunkt (Ollama, AI Core :8001/v1, LM Studio, llama.cpp…).",
        "Any OpenAI-compatible endpoint (Ollama, AI Core :8001/v1, LM Studio, llama.cpp…)."
      ),
    })}
    ${sectionCard(panel, "llm_settings", {
      title: panel._t("Modell-Tuning & Antwortverhalten", "Model tuning & response behavior"),
    })}
  </div>`;
}

// ── VIEW 4: DIALOG & VISION ────────────────────────────────────────────────

export function viewDialog(panel) {
  return `<div class="cols">
    ${sectionCard(panel, "vision_audio", {
      title: panel._t("Sprache, Kamera-Vision & Audio", "Voice, camera vision & audio"),
    })}
    ${sectionCard(panel, "system_fallback", {
      title: panel._t("System, Offline-Fallback & Standort", "System, offline fallback & location"),
    })}
  </div>`;
}

// ── VIEW 5: VOICE ──────────────────────────────────────────────────────────

export function viewVoice(panel) {
  const v = panel._voice;
  const settings = sectionCard(panel, "voice", {
    title: panel._t("Stimmerkennung (TitaNet-small)", "Voice recognition (TitaNet-small)"),
  });
  if (!v) return `<div class="cols">${settings}<div class="card"><div class="loading">${panel._t("Scanne Stimmen…", "Scanning voices…")}</div></div></div>`;

  const sats = v.satellites || [];
  const people = (v.people || [])
    .map((p) => {
      const enrolling = panel._enrollFor === p.id;
      return `<div class="person">
        <div class="head">
          <div class="avatar ${p.samples ? "" : "off"}">${esc((p.name || "?").trim().charAt(0).toUpperCase())}</div>
          <div>
            <div style="font-weight:700">${esc(p.name)}</div>
            <div class="small">${p.samples ? `${p.samples} ${panel._t("Samples", "samples")}` : panel._t("nicht eingelernt", "not enrolled")}</div>
          </div>
        </div>
        ${p.rooms.length ? `<div class="bars">${p.rooms.map((r) => `<div class="bar" style="grid-template-columns:1fr 70px 26px"><em>${esc(r.room)}</em><div class="track"><div class="fill" style="width:${Math.min(100, r.samples * 10)}%"></div></div><span>${r.samples}</span></div>`).join("")}</div>` : ""}
        ${enrolling
          ? `<select data-act="enrollsat">${sats.map((s) => `<option value="${esc(s.device_id)}">${esc(s.name)}</option>`).join("")}</select>
             <div class="row"><button class="btn sm" data-act="enrollgo" data-p="${esc(p.id)}">${panel._t("Auf Satellit starten", "Start on satellite")}</button><button class="btn ghost sm" data-act="enrollcancel">${panel._t("Abbrechen", "Cancel")}</button></div>`
          : `<div class="row">${v.enabled && sats.length ? `<button class="btn sm" data-act="enroll" data-p="${esc(p.id)}">${p.samples ? panel._t("Samples ergänzen", "Add samples") : panel._t("Einlernen", "Enroll")}</button>` : ""}
             ${p.samples ? `<button class="btn danger sm" data-act="voicedel" data-p="${esc(p.id)}" data-n="${esc(p.name)}">${panel._t("Löschen", "Delete")}</button>` : ""}</div>`}
      </div>`;
    })
    .join("");

  const notes = [];
  if (!v.enabled) notes.push(panel._t("Stimmerkennung ist aus. Oben aktivieren und speichern, um Stimmen einzulernen.", "Voice recognition is off. Turn it on above and save to enroll voices."));
  if (v.error) notes.push(`${panel._t("Modell-Fehler", "Model unavailable")}: ${v.error}`);
  if ((v.pipelines_pending || []).length) notes.push(`${panel._t("Pipelines noch nicht verknüpft", "Pipelines not yet linked")}: ${v.pipelines_pending.join(", ")}`);
  if ((v.rooms_without_samples || []).length) notes.push(`${panel._t("Zusätzliche Samples empfohlen für", "More samples recommended for")}: ${v.rooms_without_samples.join(", ")}`);

  return `<div class="cols">
    ${settings}
    <div class="card">
      <h2>${panel._t("Status & Satelliten", "Status & Satellites")}</h2>
      <div class="sub">${panel._t(
        "Beim Einlernen stellt der gewählte Satellit kurze Fragen — einfach in normaler Stimme antworten.",
        "Enrolling makes the chosen satellite ask a few short questions — answer in your normal voice."
      )}</div>
      ${notes.length
        ? `<div class="list">${notes.map((n) => `<div class="item"><span class="chip a">!</span><div class="grow small">${esc(n)}</div></div>`).join("")}</div>`
        : `<div class="chips"><span class="chip g">● ${panel._t("Pipelines aktiv", "Pipelines linked")}</span><span class="chip v">${sats.length} ${panel._t("Satelliten", "satellites")}</span></div>`}
    </div>
    <div class="card wide"><h2>${panel._t("Personen", "People")}</h2><div class="people">${people || `<div class="empty">${panel._t("Keine Personen-Entitäten in Home Assistant", "No person entities in Home Assistant")}</div>`}</div></div>
  </div>`;
}

// ── VIEW 6: MEMORY (AI Core + AI Plugin unified) ───────────────────────────

export function viewMemory(panel) {
  const coreOn = panel._coreEnabled();
  const tabs = `
    <div class="subtabs">
      ${coreOn ? `
        <button class="subtab ${panel._memSub === "core_buffer" ? "on" : ""}" data-memsub="core_buffer">${panel._t("AI Core · Kurzzeit-Buffer", "AI Core · Short-term Buffer")}</button>
        <button class="subtab ${panel._memSub === "core_diary" ? "on" : ""}" data-memsub="core_diary">${panel._t("AI Core · Tagebuch (ChromaDB)", "AI Core · Diary (ChromaDB)")}</button>
        <button class="subtab ${panel._memSub === "core_graph" ? "on" : ""}" data-memsub="core_graph">${panel._t("AI Core · Fakten-Graph (KùzuDB)", "AI Core · Knowledge Graph (KùzuDB)")}</button>
      ` : ""}
      <button class="subtab ${panel._memSub === "plugin" ? "on" : ""}" data-memsub="plugin">${panel._t("AI Plugin · Fakten, Tagebuch & Alarme", "AI Plugin · Facts, Diary & Alarms")}</button>
    </div>`;

  if (panel._memSub === "plugin") {
    return `${tabs}${viewPluginMemory(panel)}`;
  }

  return `${tabs}${viewCoreMemory(panel)}`;
}

export function viewPluginMemory(panel) {
  const isDe = panel._isDe();
  const settings = sectionCard(panel, "memory", {
    title: panel._t("AI Plugin Gedächtnis-Einstellungen", "AI Plugin Memory Settings"),
  });
  const m = panel._memory;
  if (!m) return `<div class="cols">${settings}<div class="card"><div class="loading">${panel._t("Lade Plugin-Gedächtnis…", "Loading plugin memory…")}</div></div></div>`;

  const fe = panel._factEdit;
  const facts = (m.facts || [])
    .filter((g) => g.facts.length)
    .map(
      (g) => `<div class="owner">${esc(g.owner)}</div><div class="list">${g.facts
        .map((f, i) =>
          fe && fe.key === g.key && fe.i === i
            ? `<div class="item"><div class="grow"><textarea id="factedit" rows="2" style="min-height:60px">${esc(f)}</textarea><div class="row" style="margin-top:6px"><button class="btn sm" data-act="factsave" data-key="${esc(g.key)}" data-i="${i}" data-fact="${esc(f)}">${panel._t("Speichern", "Save")}</button><button class="btn ghost sm" data-act="factcancel">${panel._t("Abbrechen", "Cancel")}</button></div></div></div>`
            : `<div class="item"><div class="grow msg">${esc(f)}</div><button class="x edit" title="${panel._t("Bearbeiten", "Edit")}" data-act="factedit" data-key="${esc(g.key)}" data-i="${i}">✎</button><button class="x" title="${panel._t("Vergessen", "Forget")}" data-act="forget" data-key="${esc(g.key)}" data-i="${i}" data-fact="${esc(f)}">×</button></div>`
        )
        .join("")}</div>`
    )
    .join("");

  const owners = m.owners || [];
  const add = owners.length
    ? `<div class="addfact">
        <select id="factowner">${owners.map((o) => `<option value="${esc(o.key)}">${esc(o.owner)}</option>`).join("")}</select>
        <input id="factnew" placeholder="${panel._t("Neuer Fakt, z. B. trinkt Kaffee schwarz", "New fact, e.g. prefers tea over coffee")}">
        <button class="btn sm" data-act="factadd">${panel._t("Hinzufügen", "Add")}</button>
      </div>`
    : "";

  const de = panel._diaryEdit;
  const diary = (m.diary || [])
    .map((n) =>
      de === n.id
        ? `<div class="item"><div class="grow"><div class="t">${esc(when(n.time, isDe))} · ${esc(n.owner)}</div><textarea id="diaryedit" rows="3" style="min-height:70px">${esc(n.text)}</textarea><div class="row" style="margin-top:6px"><button class="btn sm" data-act="diarysave" data-id="${esc(n.id)}" data-text="${esc(n.text)}">${panel._t("Speichern", "Save")}</button><button class="btn ghost sm" data-act="diarycancel">${panel._t("Abbrechen", "Cancel")}</button></div></div></div>`
        : `<div class="item"><div class="grow"><div class="t">${esc(when(n.time, isDe))} · ${esc(n.owner)}</div><div class="msg">${esc(n.text)}</div></div><button class="x edit" title="${panel._t("Bearbeiten", "Edit")}" data-act="diaryedit" data-id="${esc(n.id)}">✎</button><button class="x" title="${panel._t("Löschen", "Delete")}" data-act="diarydel" data-id="${esc(n.id)}">×</button></div>`
    )
    .join("");

  const jobs = (m.scheduled || [])
    .map(
      (j) => `<div class="item"><span class="chip ${j.kind === "alarm" ? "m" : j.kind === "command" ? "v" : ""}">${esc(j.kind)}</span><div class="grow"><div class="t">${esc(when(j.due, isDe))}${j.repeat ? ` · ${esc(j.repeat)}` : ""}${j.device ? ` · ${esc(j.device)}` : ""}${j.person ? ` · ${esc(j.person)}` : ""}</div><div class="msg">${esc(j.text || "")}</div></div><button class="x" title="${panel._t("Abbrechen", "Cancel")}" data-act="jobdel" data-id="${esc(j.id)}">×</button></div>`
    )
    .join("");

  return `<div class="cols">
    ${settings}
    <div class="card">
      <h2>${panel._t("Gespeicherte Fakten (AI Plugin)", "Saved Facts (AI Plugin)")}</h2>
      <div class="sub">${m.memory_on ? panel._t("Fakten pro Person.", "Saved facts per person.") : panel._t("Langzeitgedächtnis ist im Plugin ausgeschaltet (ideal wenn AI Core das Gedächtnis übernimmt).", "Plugin memory is off (ideal when AI Core manages memory).")}</div>
      ${facts || `<div class="empty">${panel._t("Keine Fakten gespeichert", "Nothing saved")}</div>`}${add}
    </div>
    <div class="card">
      <h2>${panel._t("Geplante Alarme & Erinnerungen", "Scheduled Alarms & Reminders")}</h2>
      <div class="list">${jobs || `<div class="empty">${panel._t("Nichts geplant", "Nothing scheduled")}</div>`}</div>
    </div>
    <div class="card wide">
      <h2>${panel._t("Plugin-Tagebuch", "Plugin Diary")}</h2>
      <div class="list">${diary || `<div class="empty">${panel._t("Keine Einträge", "No notes")}</div>`}</div>
    </div>
  </div>`;
}

// ── VIEW 7: TOOLS & MCP ────────────────────────────────────────────────────

export function viewTools(panel) {
  const mcp = panel._mcp;
  let servers = `<div class="loading">${panel._t("Lade MCP-Server…", "Probing MCP servers…")}</div>`;
  if (mcp && panel._mcpEdit) {
    const rows = panel._mcpEdit
      .map((s, pos) => {
        const st = s.status || { state: "new", tools: 0 };
        const stCls = { connected: "g", builtin: "v", connecting: "a", reconnecting: "a", new: "x" }[st.state] || "r";
        const stText =
          st.state === "builtin"
            ? panel._t("eingebaut", "built in")
            : st.state === "connected"
            ? `${panel._t("verbunden", "linked")} · ${st.tools} ${st.tools === 1 ? "tool" : "tools"}`
            : st.state;
        const head = `<div class="top">
          <span class="chip ${s.transport === "stdio" ? "v" : ""}">${esc(s.transport)}</span>
          <div class="grow">${esc(s.transport === "stdio" ? [s.command, ...(s.args || [])].join(" ") : s.url)}</div>
          <span class="chip ${stCls}">${esc(stText)}</span>
          <button class="x" title="${panel._t("Entfernen", "Remove")}" data-act="mcprm" data-pos="${pos}">×</button>
        </div>`;
        const own = s.own_ha
          ? `<div class="small">${panel._t("Home Assistants eigene Tools sind bereits eingebaut — dieser Server wird übersprungen.", "Home Assistant's own tools are built in — this server is skipped.")}</div>`
          : "";
        if (s.transport === "stdio") {
          return `<div class="server">${head}${own}
            <div class="row"><input data-mcp="${pos}" data-mf="command" value="${esc(s.command)}" placeholder="${panel._t("Befehl", "command")}"><input data-mcp="${pos}" data-mf="args" value="${esc((s.args || []).join(" "))}" placeholder="${panel._t("Argumente", "arguments")}"></div>
            ${(s.env || []).map((e, j) => `<div class="envrow"><input data-mcp="${pos}" data-env="${j}" data-ef="name" value="${esc(e.name)}" placeholder="ENV_NAME"><input type="password" autocomplete="new-password" data-mcp="${pos}" data-env="${j}" data-ef="value" value="${esc(e.value || "")}" placeholder="${e.is_set ? panel._t("•••• gespeichert", "•••• stored") : panel._t("Wert", "value")}"><button class="x" data-act="envrm" data-pos="${pos}" data-j="${j}">×</button></div>`).join("")}
            <div><button class="btn ghost sm" data-act="envadd" data-pos="${pos}">+ ${panel._t("Variable", "Variable")}</button></div></div>`;
        }
        return `<div class="server">${head}${own}
          <div class="row"><input type="url" data-mcp="${pos}" data-mf="url" value="${esc(s.url)}" placeholder="https://…/mcp"><input type="password" autocomplete="new-password" data-mcp="${pos}" data-mf="token" value="${esc(s.token || "")}" placeholder="${s.token_set ? panel._t("•••• Token gespeichert", "•••• token stored") : panel._t("Bearer-Token (optional)", "bearer token (optional)")}"></div></div>`;
      })
      .join("");

    const presets = (mcp.presets || []).map((p) => `<option value="${esc(p.key)}">${esc(p.label)}</option>`).join("");
    const preset = panel._presetPick ? (mcp.presets || []).find((p) => p.key === panel._presetPick) : null;
    servers = `<div class="list" style="gap:10px;">${rows || `<div class="empty">${panel._t("Keine MCP-Server konfiguriert", "No MCP servers configured")}</div>`}</div>
      <div class="row wrap" style="margin-top:12px;">
        <select data-act="presetpick" style="flex:1 1 260px;"><option value="">+ ${panel._t("Beliebten MCP-Server hinzufügen…", "Add a popular MCP server…")}</option>${presets}</select>
        <button class="btn ghost sm" data-act="mcpadd" data-t="http">+ HTTP</button>
        <button class="btn ghost sm" data-act="mcpadd" data-t="stdio">+ stdio</button>
      </div>
      ${preset && preset.needs_value ? `<div class="row" style="margin-top:10px;"><input id="presetval" placeholder="${esc(preset.placeholder || preset.value_label || "")}"><button class="btn sm" data-act="presetadd">${panel._t("Hinzufügen", "Add")}</button></div>` : ""}
      ${panel._mcpErrors?.length ? `<div class="list" style="margin-top:10px;">${panel._mcpErrors.map((e) => `<div class="item"><span class="chip r">✕</span><div class="grow small">Server ${e.index + 1}: ${esc(e.field)} — ${esc(e.error.replace(/_/g, " "))}</div></div>`).join("")}</div>` : ""}`;
  }

  return `<div class="cols">
    ${sectionCard(panel, "tools", { title: panel._t("Eingebaute Tools & To-Do-Injektor", "Built-in features & To-do injector") })}
    ${sectionCard(panel, "web_search", { title: panel._t("Websuche", "Web search") })}
    ${sectionCard(panel, "admin_mcp", { title: panel._t("Admin-MCP Zugriffsschutz", "Admin-MCP access control"), wide: true })}
    <div class="card wide">
      <h2>${panel._t("MCP-Server", "MCP servers")}</h2>
      <div class="sub">${mcp ? `${esc(mcp.builtin_tools)} ${panel._t("Home-Assistant-Tools sind direkt eingebaut.", "Home Assistant tools are built in.")} ` : ""}${panel._t("Weitere Tool-Server per HTTP oder stdio.", "Additional external tool servers via HTTP or stdio.")}</div>
      ${servers}
    </div>
  </div>`;
}

export async function addPreset(panel, key, val) {
  try {
    const server = await panel._ws("ai_plugin/mcp/preset", val ? { key, value: val } : { key });
    server._dirty = true;
    panel._mcpEdit.push(server);
    panel._presetPick = null;
  } catch (err) {
    panel._toast(err.message || String(err), true);
  }
  panel._renderMain();
  panel._renderNav();
}

export function mcpDirty(panel) {
  if (!panel._mcpEdit || !panel._mcp) return false;
  if (panel._mcpEdit._dirty || panel._mcpEdit.length !== panel._mcp.servers.length) return true;
  return panel._mcpEdit.some((s) => s._dirty);
}