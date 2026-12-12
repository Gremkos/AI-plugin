/*
 * AI Studio — Main Tab Views (Studio, Model, Dialog, Voice, Memory, Tools/MCP)
 */

import { esc, ago, when, dateTime } from "./utils.js";

export const tabMethods = {
  // ── VIEW 1: STUDIO (Overview) ──────────────────────────────────────────

  _viewStudio() {
    const s = this._status;
    const isDe = this._isDe();
    if (!s) return `<div class="loading">${this._t("Lade Telemetrie…", "Loading telemetry…")}</div>`;
    if (s.error) return `<div class="card"><h2>${this._t("Kein Link", "No link")}</h2><div class="sub">${esc(s.error)}</div></div>`;

    const [cls, text] = this._health();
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
            ? this._t("dauerhaft geladen", "kept loaded")
            : `${this._t("entlädt um", "unloads at")} ${until.toLocaleTimeString(isDe ? "de-DE" : undefined, { hour: "2-digit", minute: "2-digit" })}`;
        memLine = `${esc(ol.size_gb ?? "?")} GB · ${ol.gpu_pct != null ? `${esc(ol.gpu_pct)}% GPU` : "GPU"}${ol.context ? ` · ${this._t("Kontext", "context")} ${esc(ol.context)}` : ""} · ${esc(keep)}`;
      } else {
        memLine = `<span style="color:var(--amber)">${this._t("kalt (nicht im VRAM geladen)", "cold (not loaded in VRAM)")}</span>`;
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
            <button class="btn ghost sm" data-act="recheck">${this._t("Jetzt prüfen", "Check now")}</button>
            <button class="btn ghost sm" data-act="reload">${this._t("Plugin neu laden", "Reload plugin")}</button>
          </div>
          <div class="big">${esc(s.model || this._t("kein Modell", "no model"))}</div>
          <div class="linkgrid">
            <dl class="kv">
              <dt>Server</dt><dd>${esc(s.server || "-")}</dd>
              ${h.reachable
                ? `<dt>${this._t("Modelle", "Models")}</dt><dd>${esc(h.models)} ${this._t("verfügbar", "available")}${h.model_listed === false ? ` · <span style="color:var(--amber)">${this._t("nicht gelistet", "not listed")}</span>` : ""}</dd>`
                : `<dt>${this._t("Fehler", "Error")}</dt><dd style="color:var(--red)">${esc(h.error || this._t("nicht erreichbar", "unreachable"))}</dd>`}
              ${memLine ? `<dt>VRAM</dt><dd>${memLine}</dd>` : ""}
              <dt>${this._t("Läuft seit", "Running since")}</dt><dd>${esc(dateTime(a.started))}</dd>
              ${a.last_error ? `<dt>${this._t("Letzter Fehler", "Last error")}</dt><dd style="color:var(--red)">${esc(a.last_error)}</dd>` : ""}
            </dl>
            <div class="sparks">
              ${this._spark(lat, this._t("Server-Latenz", "Server latency"), "ms", (h.history || []).length)}
              ${this._spark(replies, this._t("Antwortzeit (Turns)", "Reply time (turns)"), "s", replies.length)}
            </div>
          </div>
        </div>

        ${this._renderCoreQuickCard()}
      </div>

      <div class="tiles">
        <div class="tile c"><b>${c.turns || 0}</b><span>Turns</span></div>
        <div class="tile"><b>${a.avg_seconds != null ? `${a.avg_seconds}s` : "–"}</b><span>${this._t("Ø Antwortzeit", "Avg reply")}</span></div>
        <div class="tile a"><b>${sgTotal}</b><span>Safeguards</span></div>
        <div class="tile m"><b>${c.offline || 0}</b><span>${this._t("Assist Fallbacks", "Assist handoffs")}</span></div>
        <div class="tile"><b>${c.echo || 0}</b><span>${this._t("Echos gefiltert", "Echoes dropped")}</span></div>
        <div class="tile"><b>${s.tools_builtin ?? 0}+${s.mcp?.tools ?? 0}</b><span>Tools HA+MCP</span></div>
        <div class="tile"><b>${s.mcp?.connected ?? 0}/${s.mcp?.total ?? 0}</b><span>${this._t("MCP Aktiv", "MCP linked")}</span></div>
        <div class="tile m"><b>${s.voice?.enabled ? (s.voice.people ?? 0) : this._t("aus", "off")}</b><span>${this._t("Stimmen", "Voices")}</span></div>
        <div class="tile"><b>${s.diary_notes}</b><span>${this._t("Plugin Tagebuch", "Plugin diary")}</span></div>
        <div class="tile"><b>${s.scheduled}</b><span>${this._t("Geplant", "Scheduled")}</span></div>
      </div>

      <div class="cols">
        <div class="card">
          <h2>${this._t("Tool-Nutzung", "Tool usage")}</h2>
          <div class="sub">${this._t("Seit dem letzten Neustart.", "Since the last start.")}</div>
          ${Object.keys(tools).length
            ? `<div class="bars">${Object.entries(tools).map(([k, v]) => `<div class="bar"><em>${esc(k)}</em><div class="track"><div class="fill" style="width:${(v / tmax) * 100}%"></div></div><span>${v}</span></div>`).join("")}</div>`
            : `<div class="empty">${this._t("Noch keine Tools genutzt", "No tools used yet")}</div>`}
        </div>
        <div class="card">
          <h2>Safeguards &amp; Features</h2>
          <div class="sub">${this._t("Korrekturen seit dem letzten Neustart.", "Checks that changed a reply since the last start.")}</div>
          ${sgTotal
            ? `<div class="bars">${Object.entries(sg).map(([k, v]) => `<div class="bar amber"><em>${esc(k)}</em><div class="track"><div class="fill" style="width:${(v / smax) * 100}%"></div></div><span>${v}</span></div>`).join("")}</div>`
            : `<div class="empty">${this._t("Keine Eingriffe", "None fired")}</div>`}
          <h2 style="margin-top:16px">${this._t("Eingebaute Features", "Built-in features")}</h2>
          <div class="chips">${(s.features || []).map((f) => `<span class="chip ${featuresOff.has(f) ? "x" : "g"}">${featuresOff.has(f) ? "○" : "●"} ${esc(this._fieldLabel("tools", f))}</span>`).join("")}</div>
        </div>
      </div>

      <div class="card">
        <h2>${this._t("Live-Feed", "Live feed")}</h2>
        <div class="sub">${this._t(
          `Die letzten ${a.turns ? a.turns.length : 0} Turns im RAM (aktualisiert alle 5 Sekunden).`,
          `Last ${a.turns ? a.turns.length : 0} turns in memory (updates every 5 seconds).`
        )}</div>
        <div class="feed">${turns || `<div class="empty">${this._t("Warte auf den ersten Turn…", "Waiting for the first turn…")}</div>`}</div>
      </div>`;
  },

  _spark(values, title, unit, count) {
    const pts = values.filter((v) => v != null);
    if (pts.length < 2) {
      return `<div class="spark"><div class="spark-t">${esc(title)}</div><div class="small">${count ? this._t("sammle Daten…", "collecting…") : this._t("noch keine Daten", "no data yet")}</div></div>`;
    }
    const W = 280, H = 48, max = Math.max(...pts) || 1, n = values.length;
    const x = (i) => (n === 1 ? W / 2 : (i * W) / (n - 1));
    const y = (v) => H - 4 - (v / max) * (H - 10);
    const line = values.map((v, i) => (v == null ? null : `${x(i).toFixed(1)},${y(v).toFixed(1)}`)).filter(Boolean).join(" ");
    const fails = values.map((v, i) => (v == null ? `<circle cx="${x(i).toFixed(1)}" cy="${H - 3}" r="2.5" fill="var(--red)"/>` : "")).join("");
    const last = pts[pts.length - 1];
    const avg = pts.reduce((p, q) => p + q, 0) / pts.length;
    const fmt = (v) => (unit === "ms" ? Math.round(v) : Math.round(v * 10) / 10);
    return `<div class="spark"><div class="spark-t">${esc(title)}<span>${this._t("jetzt", "now")} ${fmt(last)} ${unit} · ${this._t("Ø", "avg")} ${fmt(avg)} · max ${fmt(max)}</span></div>
      <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><polyline points="${line}" fill="none" stroke="var(--cyan)" stroke-width="1.6" vector-effect="non-scaling-stroke"/>${fails}</svg></div>`;
  },

  // ── VIEW 3: MODEL ──────────────────────────────────────────────────────

  _viewModel() {
    return `<div class="cols">
      ${this._sectionCard("provider", {
        title: this._t("Modell-Server (Provider)", "Model server (Provider)"),
        sub: this._t(
          "OpenAI-kompatibler Endpunkt (Ollama, AI Core :8001/v1, LM Studio, llama.cpp…).",
          "Any OpenAI-compatible endpoint (Ollama, AI Core :8001/v1, LM Studio, llama.cpp…)."
        ),
      })}
      ${this._sectionCard("llm_settings", {
        title: this._t("Modell-Tuning & Antwortverhalten", "Model tuning & response behavior"),
      })}
    </div>`;
  },

  // ── VIEW 4: DIALOG & VISION ────────────────────────────────────────────

  _viewDialog() {
    return `<div class="cols">
      ${this._sectionCard("vision_audio", {
        title: this._t("Sprache, Kamera-Vision & Audio", "Voice, camera vision & audio"),
      })}
      ${this._sectionCard("system_fallback", {
        title: this._t("System, Offline-Fallback & Standort", "System, offline fallback & location"),
      })}
    </div>`;
  },

  // ── VIEW 5: VOICE ──────────────────────────────────────────────────────

  _viewVoice() {
    const v = this._voice;
    const settings = this._sectionCard("voice", {
      title: this._t("Stimmerkennung (TitaNet-small)", "Voice recognition (TitaNet-small)"),
    });
    if (!v) return `<div class="cols">${settings}<div class="card"><div class="loading">${this._t("Scanne Stimmen…", "Scanning voices…")}</div></div></div>`;

    const sats = v.satellites || [];
    const people = (v.people || [])
      .map((p) => {
        const enrolling = this._enrollFor === p.id;
        return `<div class="person">
          <div class="head">
            <div class="avatar ${p.samples ? "" : "off"}">${esc((p.name || "?").trim().charAt(0).toUpperCase())}</div>
            <div>
              <div style="font-weight:700">${esc(p.name)}</div>
              <div class="small">${p.samples ? `${p.samples} ${this._t("Samples", "samples")}` : this._t("nicht eingelernt", "not enrolled")}</div>
            </div>
          </div>
          ${p.rooms.length ? `<div class="bars">${p.rooms.map((r) => `<div class="bar" style="grid-template-columns:1fr 70px 26px"><em>${esc(r.room)}</em><div class="track"><div class="fill" style="width:${Math.min(100, r.samples * 10)}%"></div></div><span>${r.samples}</span></div>`).join("")}</div>` : ""}
          ${enrolling
            ? `<select data-act="enrollsat">${sats.map((s) => `<option value="${esc(s.device_id)}">${esc(s.name)}</option>`).join("")}</select>
               <div class="row"><button class="btn sm" data-act="enrollgo" data-p="${esc(p.id)}">${this._t("Auf Satellit starten", "Start on satellite")}</button><button class="btn ghost sm" data-act="enrollcancel">${this._t("Abbrechen", "Cancel")}</button></div>`
            : `<div class="row">${v.enabled && sats.length ? `<button class="btn sm" data-act="enroll" data-p="${esc(p.id)}">${p.samples ? this._t("Samples ergänzen", "Add samples") : this._t("Einlernen", "Enroll")}</button>` : ""}
               ${p.samples ? `<button class="btn danger sm" data-act="voicedel" data-p="${esc(p.id)}" data-n="${esc(p.name)}">${this._t("Löschen", "Delete")}</button>` : ""}</div>`}
        </div>`;
      })
      .join("");

    const notes = [];
    if (!v.enabled) notes.push(this._t("Stimmerkennung ist aus. Oben aktivieren und speichern, um Stimmen einzulernen.", "Voice recognition is off. Turn it on above and save to enroll voices."));
    if (v.error) notes.push(`${this._t("Modell-Fehler", "Model unavailable")}: ${v.error}`);
    if ((v.pipelines_pending || []).length) notes.push(`${this._t("Pipelines noch nicht verknüpft", "Pipelines not yet linked")}: ${v.pipelines_pending.join(", ")}`);
    if ((v.rooms_without_samples || []).length) notes.push(`${this._t("Zusätzliche Samples empfohlen für", "More samples recommended for")}: ${v.rooms_without_samples.join(", ")}`);

    return `<div class="cols">
      ${settings}
      <div class="card">
        <h2>${this._t("Status & Satelliten", "Status & Satellites")}</h2>
        <div class="sub">${this._t(
          "Beim Einlernen stellt der gewählte Satellit kurze Fragen — einfach in normaler Stimme antworten.",
          "Enrolling makes the chosen satellite ask a few short questions — answer in your normal voice."
        )}</div>
        ${notes.length
          ? `<div class="list">${notes.map((n) => `<div class="item"><span class="chip a">!</span><div class="grow small">${esc(n)}</div></div>`).join("")}</div>`
          : `<div class="chips"><span class="chip g">● ${this._t("Pipelines aktiv", "Pipelines linked")}</span><span class="chip v">${sats.length} ${this._t("Satelliten", "satellites")}</span></div>`}
      </div>
      <div class="card wide"><h2>${this._t("Personen", "People")}</h2><div class="people">${people || `<div class="empty">${this._t("Keine Personen-Entitäten in Home Assistant", "No person entities in Home Assistant")}</div>`}</div></div>
    </div>`;
  },

  // ── VIEW 6: MEMORY (AI Core + AI Plugin unified) ───────────────────────

  _viewMemory() {
    const coreOn = this._coreEnabled();
    const sub = coreOn ? this._memSub : "plugin";
    const tabs = `
      <div class="subtabs">
        ${coreOn ? `
          <button class="subtab ${sub === "core_buffer" ? "on" : ""}" data-memsub="core_buffer">${this._t("AI Core · Kurzzeit-Buffer", "AI Core · Short-term Buffer")}</button>
          <button class="subtab ${sub === "core_diary" ? "on" : ""}" data-memsub="core_diary">${this._t("AI Core · Tagebuch (ChromaDB)", "AI Core · Diary (ChromaDB)")}</button>
          <button class="subtab ${sub === "core_graph" ? "on" : ""}" data-memsub="core_graph">${this._t("AI Core · Fakten-Graph (KùzuDB)", "AI Core · Knowledge Graph (KùzuDB)")}</button>
        ` : ""}
        <button class="subtab ${sub === "plugin" ? "on" : ""}" data-memsub="plugin">${this._t("AI Plugin · Fakten, Tagebuch & Alarme", "AI Plugin · Facts, Diary & Alarms")}</button>
      </div>`;

    if (sub === "plugin") {
      return `${tabs}${this._viewPluginMemory()}`;
    }

    if (!this._coreStatus?.online) {
      return `${tabs}<div class="card"><h2>AI Core offline</h2><div class="notice amber">${esc(this._coreStatus?.error || this._t("AI Core ist nicht erreichbar.", "AI Core is unreachable."))}</div></div>`;
    }

    const countText =
      this._coreMemData === null
        ? this._t("Lade…", "Loading…")
        : `${this._coreMemData.total || 0} ${this._t("Einträge", "entries")}`;

    return `${tabs}
      <div class="card">
        <div class="row wrap" style="justify-content:space-between; margin-bottom:10px;">
          <input id="cm-search" type="search" placeholder="${this._t("Durchsuchen…", "Search…")}" value="${esc(this._coreMemSearch)}" style="flex:1; min-width:200px;">
          ${this._memSub === "core_buffer" ? `
            <select id="cm-buf-filter" style="width:auto;">
              <option value="all" ${this._coreBufFilter === "all" ? "selected" : ""}>${this._t("Alle Nachrichten", "All messages")}</option>
              <option value="0" ${this._coreBufFilter === "0" ? "selected" : ""}>${this._t("Nur offene (🕒)", "Pending only (🕒)")}</option>
              <option value="1" ${this._coreBufFilter === "1" ? "selected" : ""}>${this._t("Nur archivierte (✅)", "Archived only (✅)")}</option>
            </select>` : ""}
          <span class="chip" id="cm-count">${countText}</span>
          <button class="btn ghost sm" data-act="cm-refresh">${this._t("Aktualisieren", "Refresh")}</button>
        </div>

        ${this._memSub === "core_graph" ? `
          <div class="row wrap" style="margin-bottom:10px;">
            <input id="cm-g-subj" placeholder="${this._t("Subjekt (z. B. Alex)", "Subject (e.g. Alex)")}" style="flex:1; min-width:130px;">
            <input id="cm-g-rel" placeholder="${this._t("Beziehung (z. B. MAG_MUSIK)", "Relationship (e.g. LIKES_MUSIC)")}" style="flex:1; min-width:150px;">
            <input id="cm-g-obj" placeholder="${this._t("Objekt (z. B. Techno)", "Object (e.g. Techno)")}" style="flex:1; min-width:150px;">
            <button class="btn sm" data-act="cm-g-add">${this._t("Fakt hinzufügen", "Add fact")}</button>
          </div>` : ""}

        <div id="cm-list" class="list scroll-list">${this._coreMemListHtml()}</div>
      </div>`;
  },

  _coreMemListHtml() {
    if (this._coreMemError) {
      return `<div class="notice red">${this._t("Fehler beim Laden", "Failed to load")}: ${esc(this._coreMemError)}</div>`;
    }
    if (this._coreMemData === null) {
      return `<div class="loading">${this._t("Lade Einträge…", "Loading entries…")}</div>`;
    }
    const items = this._coreMemData.items || [];
    if (!items.length) return `<div class="empty">${this._t("Keine Einträge gefunden.", "No entries found.")}</div>`;

    if (this._memSub === "core_buffer") {
      return items
        .map(
          (m) => `<div class="item"><div class="grow"><div class="t"><span class="chip ${m.archived ? "g" : "a"}">${m.archived ? this._t("✅ Archiviert", "✅ Archived") : this._t("🕒 Offen", "🕒 Pending")}</span><b style="color:var(--text);">${esc(m.speaker)}</b><span>#${esc(m.id)} · ${esc(m.timestamp || "")}</span></div><div class="msg">${esc(m.content)}</div></div><div class="row"><button class="btn ghost sm" data-act="cm-buf-tog" data-id="${esc(m.id)}">${m.archived ? this._t("Öffnen", "Reopen") : this._t("Archivieren", "Archive")}</button><button class="btn danger sm" data-act="cm-buf-del" data-id="${esc(m.id)}">${this._t("Löschen", "Delete")}</button></div></div>`
        )
        .join("");
    }

    if (this._memSub === "core_diary") {
      return items
        .map((d) => {
          const docId = d.id != null ? String(d.id) : "";
          const docText = d.document ?? d.text ?? "";
          return `<div class="item"><div class="grow"><div class="t"><span>${esc(d.timestamp || this._t("ohne Zeitstempel", "no timestamp"))}</span>${docId ? `<span>· ID ${esc(docId.slice(0, 10))}</span>` : ""}</div><div class="msg">${esc(docText || this._t("(leerer Eintrag)", "(empty entry)"))}</div></div>${docId ? `<button class="btn danger sm" data-act="cm-diary-del" data-id="${esc(docId)}">${this._t("Löschen", "Delete")}</button>` : ""}</div>`;
        })
        .join("");
    }

    return items
      .map(
        (f) => `<div class="triplet"><div class="tflow"><span class="tnode">${esc(f.subject)}</span><span class="trel">${esc(f.relationship)}</span><span class="tnode">${esc(f.object)}</span></div><button class="btn danger sm" data-act="cm-g-del" data-subj="${esc(f.subject)}" data-rel="${esc(f.relationship)}" data-obj="${esc(f.object)}">${this._t("Löschen", "Delete")}</button></div>`
      )
      .join("");
  },

  _renderCoreMemListOnly() {
    const list = this.shadowRoot.getElementById("cm-list");
    const cnt = this.shadowRoot.getElementById("cm-count");
    if (cnt) {
      cnt.textContent =
        this._coreMemData === null
          ? this._t("Lade…", "Loading…")
          : `${this._coreMemData.total || 0} ${this._t("Einträge", "entries")}`;
    }
    if (list) list.innerHTML = this._coreMemListHtml();
  },

  _viewPluginMemory() {
    const isDe = this._isDe();
    const settings = this._sectionCard("memory", {
      title: this._t("AI Plugin Gedächtnis-Einstellungen", "AI Plugin Memory Settings"),
    });
    const m = this._memory;
    if (!m) return `<div class="cols">${settings}<div class="card"><div class="loading">${this._t("Lade Plugin-Gedächtnis…", "Loading plugin memory…")}</div></div></div>`;

    const fe = this._factEdit;
    const facts = (m.facts || [])
      .filter((g) => g.facts.length)
      .map(
        (g) => `<div class="owner">${esc(g.owner)}</div><div class="list">${g.facts
          .map((f, i) =>
            fe && fe.key === g.key && fe.i === i
              ? `<div class="item"><div class="grow"><textarea id="factedit" rows="2" style="min-height:60px">${esc(f)}</textarea><div class="row" style="margin-top:6px"><button class="btn sm" data-act="factsave" data-key="${esc(g.key)}" data-i="${i}" data-fact="${esc(f)}">${this._t("Speichern", "Save")}</button><button class="btn ghost sm" data-act="factcancel">${this._t("Abbrechen", "Cancel")}</button></div></div></div>`
              : `<div class="item"><div class="grow msg">${esc(f)}</div><button class="x edit" title="${this._t("Bearbeiten", "Edit")}" data-act="factedit" data-key="${esc(g.key)}" data-i="${i}">✎</button><button class="x" title="${this._t("Vergessen", "Forget")}" data-act="forget" data-key="${esc(g.key)}" data-i="${i}" data-fact="${esc(f)}">×</button></div>`
          )
          .join("")}</div>`
      )
      .join("");

    const owners = m.owners || [];
    const add = owners.length
      ? `<div class="addfact">
          <select id="factowner">${owners.map((o) => `<option value="${esc(o.key)}">${esc(o.owner)}</option>`).join("")}</select>
          <input id="factnew" placeholder="${this._t("Neuer Fakt, z. B. trinkt Kaffee schwarz", "New fact, e.g. prefers tea over coffee")}">
          <button class="btn sm" data-act="factadd">${this._t("Hinzufügen", "Add")}</button>
        </div>`
      : "";

    const de = this._diaryEdit;
    const diary = (m.diary || [])
      .map((n) =>
        de === n.id
          ? `<div class="item"><div class="grow"><div class="t">${esc(when(n.time, isDe))} · ${esc(n.owner)}</div><textarea id="diaryedit" rows="3" style="min-height:70px">${esc(n.text)}</textarea><div class="row" style="margin-top:6px"><button class="btn sm" data-act="diarysave" data-id="${esc(n.id)}" data-text="${esc(n.text)}">${this._t("Speichern", "Save")}</button><button class="btn ghost sm" data-act="diarycancel">${this._t("Abbrechen", "Cancel")}</button></div></div></div>`
          : `<div class="item"><div class="grow"><div class="t">${esc(when(n.time, isDe))} · ${esc(n.owner)}</div><div class="msg">${esc(n.text)}</div></div><button class="x edit" title="${this._t("Bearbeiten", "Edit")}" data-act="diaryedit" data-id="${esc(n.id)}">✎</button><button class="x" title="${this._t("Löschen", "Delete")}" data-act="diarydel" data-id="${esc(n.id)}">×</button></div>`
      )
      .join("");

    const jobs = (m.scheduled || [])
      .map(
        (j) => `<div class="item"><span class="chip ${j.kind === "alarm" ? "m" : j.kind === "command" ? "v" : ""}">${esc(j.kind)}</span><div class="grow"><div class="t">${esc(when(j.due, isDe))}${j.repeat ? ` · ${esc(j.repeat)}` : ""}${j.device ? ` · ${esc(j.device)}` : ""}${j.person ? ` · ${esc(j.person)}` : ""}</div><div class="msg">${esc(j.text || "")}</div></div><button class="x" title="${this._t("Abbrechen", "Cancel")}" data-act="jobdel" data-id="${esc(j.id)}">×</button></div>`
      )
      .join("");

    return `<div class="cols">
      ${settings}
      <div class="card">
        <h2>${this._t("Gespeicherte Fakten (AI Plugin)", "Saved Facts (AI Plugin)")}</h2>
        <div class="sub">${m.memory_on ? this._t("Fakten pro Person.", "Saved facts per person.") : this._t("Langzeitgedächtnis ist im Plugin ausgeschaltet (ideal wenn AI Core das Gedächtnis übernimmt).", "Plugin memory is off (ideal when AI Core manages memory).")}</div>
        ${facts || `<div class="empty">${this._t("Keine Fakten gespeichert", "Nothing saved")}</div>`}${add}
      </div>
      <div class="card">
        <h2>${this._t("Geplante Alarme & Erinnerungen", "Scheduled Alarms & Reminders")}</h2>
        <div class="list">${jobs || `<div class="empty">${this._t("Nichts geplant", "Nothing scheduled")}</div>`}</div>
      </div>
      <div class="card wide">
        <h2>${this._t("Plugin-Tagebuch", "Plugin Diary")}</h2>
        <div class="list">${diary || `<div class="empty">${this._t("Keine Einträge", "No notes")}</div>`}</div>
      </div>
    </div>`;
  },

  // ── VIEW 7: TOOLS & MCP ────────────────────────────────────────────────

  _viewTools() {
    const mcp = this._mcp;
    let servers = `<div class="loading">${this._t("Lade MCP-Server…", "Probing MCP servers…")}</div>`;
    if (mcp && this._mcpEdit) {
      const rows = this._mcpEdit
        .map((s, pos) => {
          const st = s.status || { state: "new", tools: 0 };
          const stCls = { connected: "g", builtin: "v", connecting: "a", reconnecting: "a", new: "x" }[st.state] || "r";
          const stText =
            st.state === "builtin"
              ? this._t("eingebaut", "built in")
              : st.state === "connected"
              ? `${this._t("verbunden", "linked")} · ${st.tools} ${st.tools === 1 ? "tool" : "tools"}`
              : st.state;
          const head = `<div class="top">
            <span class="chip ${s.transport === "stdio" ? "v" : ""}">${esc(s.transport)}</span>
            <div class="grow">${esc(s.transport === "stdio" ? [s.command, ...(s.args || [])].join(" ") : s.url)}</div>
            <span class="chip ${stCls}">${esc(stText)}</span>
            <button class="x" title="${this._t("Entfernen", "Remove")}" data-act="mcprm" data-pos="${pos}">×</button>
          </div>`;
          const own = s.own_ha
            ? `<div class="small">${this._t("Home Assistants eigene Tools sind bereits eingebaut — dieser Server wird übersprungen.", "Home Assistant's own tools are built in — this server is skipped.")}</div>`
            : "";
          if (s.transport === "stdio") {
            return `<div class="server">${head}${own}
              <div class="row"><input data-mcp="${pos}" data-mf="command" value="${esc(s.command)}" placeholder="${this._t("Befehl", "command")}"><input data-mcp="${pos}" data-mf="args" value="${esc((s.args || []).join(" "))}" placeholder="${this._t("Argumente", "arguments")}"></div>
              ${(s.env || []).map((e, j) => `<div class="envrow"><input data-mcp="${pos}" data-env="${j}" data-ef="name" value="${esc(e.name)}" placeholder="ENV_NAME"><input type="password" autocomplete="new-password" data-mcp="${pos}" data-env="${j}" data-ef="value" value="${esc(e.value || "")}" placeholder="${e.is_set ? this._t("•••• gespeichert", "•••• stored") : this._t("Wert", "value")}"><button class="x" data-act="envrm" data-pos="${pos}" data-j="${j}">×</button></div>`).join("")}
              <div><button class="btn ghost sm" data-act="envadd" data-pos="${pos}">+ ${this._t("Variable", "Variable")}</button></div></div>`;
          }
          return `<div class="server">${head}${own}
            <div class="row"><input type="url" data-mcp="${pos}" data-mf="url" value="${esc(s.url)}" placeholder="https://…/mcp"><input type="password" autocomplete="new-password" data-mcp="${pos}" data-mf="token" value="${esc(s.token || "")}" placeholder="${s.token_set ? this._t("•••• Token gespeichert", "•••• token stored") : this._t("Bearer-Token (optional)", "bearer token (optional)")}"></div></div>`;
        })
        .join("");

      const presets = (mcp.presets || []).map((p) => `<option value="${esc(p.key)}">${esc(p.label)}</option>`).join("");
      const preset = this._presetPick ? (mcp.presets || []).find((p) => p.key === this._presetPick) : null;
      servers = `<div class="list" style="gap:10px;">${rows || `<div class="empty">${this._t("Keine MCP-Server konfiguriert", "No MCP servers configured")}</div>`}</div>
        <div class="row wrap" style="margin-top:12px;">
          <select data-act="presetpick" style="flex:1 1 260px;"><option value="">+ ${this._t("Beliebten MCP-Server hinzufügen…", "Add a popular MCP server…")}</option>${presets}</select>
          <button class="btn ghost sm" data-act="mcpadd" data-t="http">+ HTTP</button>
          <button class="btn ghost sm" data-act="mcpadd" data-t="stdio">+ stdio</button>
        </div>
        ${preset && preset.needs_value ? `<div class="row" style="margin-top:10px;"><input id="presetval" placeholder="${esc(preset.placeholder || preset.value_label || "")}"><button class="btn sm" data-act="presetadd">${this._t("Hinzufügen", "Add")}</button></div>` : ""}
        ${this._mcpErrors?.length ? `<div class="list" style="margin-top:10px;">${this._mcpErrors.map((e) => `<div class="item"><span class="chip r">✕</span><div class="grow small">Server ${e.index + 1}: ${esc(e.field)} — ${esc(e.error.replace(/_/g, " "))}</div></div>`).join("")}</div>` : ""}`;
    }

    return `<div class="cols">
      ${this._sectionCard("tools", { title: this._t("Eingebaute Tools & To-Do-Injektor", "Built-in features & To-do injector") })}
      ${this._sectionCard("web_search", { title: this._t("Websuche", "Web search") })}
      ${this._sectionCard("admin_mcp", { title: this._t("Admin-MCP Zugriffsschutz", "Admin-MCP access control"), wide: true })}
      <div class="card wide">
        <h2>${this._t("MCP-Server", "MCP servers")}</h2>
        <div class="sub">${mcp ? `${esc(mcp.builtin_tools)} ${this._t("Home-Assistant-Tools sind direkt eingebaut.", "Home Assistant tools are built in.")} ` : ""}${this._t("Weitere Tool-Server per HTTP oder stdio.", "Additional external tool servers via HTTP or stdio.")}</div>
        ${servers}
      </div>
    </div>`;
  },
};