/*
 * AI Studio — Studio Tab Views (Dashboard, Models, Memory, Voice, Tools, System)
 */

import { esc, spark, timeAgo, short, strOf, arrOf } from "./utils.js";
import { field, mcpCard, subnav } from "./forms.js";
import { renderAiCoreCard } from "./aicore.js";

function renderSchemaSubset(panel, explicitKeys = [], prefixes = [], rendered = new Set(), opts = {}) {
  const schema = panel.state?.schema || {};
  const allKeys = Object.keys(schema);
  const picked = [];

  for (const k of explicitKeys) {
    if (schema[k] && !rendered.has(k)) {
      picked.push(k);
      rendered.add(k);
    }
  }
  for (const k of allKeys) {
    if (rendered.has(k)) continue;
    if (prefixes.some((p) => k.startsWith(p) || k.includes(p))) {
      picked.push(k);
      rendered.add(k);
    }
  }
  return picked.map((k) => field(panel, k, opts[k] || {})).join("");
}

export function tabDashboard(panel) {
  const s = panel.state || {};
  const de = panel.lang === "de";
  const st = s.status || {};
  const stats = s.stats || {};
  const turns = arrOf(s.recent_turns || s.turns);
  const online = Boolean(st.online || st.llm_online);
  const latHist = arrOf(st.latency_history || stats.latency_history);
  const tokHist = arrOf(st.token_history || stats.token_history);

  const avgLat = latHist.length
    ? `${Math.round(latHist.reduce((a, b) => a + b, 0) / latHist.length)} ms`
    : st.latency_ms != null
      ? `${Math.round(st.latency_ms)} ms`
      : "—";

  const lastTok = tokHist.length ? `${Math.round(tokHist.at(-1))} tok/s` : "—";

  return `
    <div class="card wide">
      <div class="linkhead">
        <span class="pill"><i class="dot ${online ? "ok" : "bad"}"></i>${esc(online ? panel.t("online") : panel.t("offline"))}</span>
        <b>${esc(strOf(st.provider || panel.draft?.ai_provider, "LLM"))}</b>
        ${st.version ? `<span class="chip v">v${esc(st.version)}</span>` : ""}
        ${st.uptime ? `<span class="chip x">⏱ ${esc(st.uptime)}</span>` : ""}
      </div>
      <div class="big">${esc(strOf(st.model || panel.draft?.ai_model, panel.t("unknown")))}</div>
      <div class="linkgrid">
        <dl class="kv">
          <dt>Endpoint</dt><dd>${esc(strOf(st.endpoint || panel.draft?.ai_base_url, "—"))}</dd>
          <dt>${de ? "Fast-Modell" : "Fast Model"}</dt><dd>${esc(strOf(panel.draft?.ai_fast_model, "—"))}</dd>
          <dt>${de ? "Vision-Modell" : "Vision Model"}</dt><dd>${esc(strOf(panel.draft?.ai_vision_model, "—"))}</dd>
          <dt>${de ? "Letzter Ping" : "Last Check"}</dt><dd>${esc(st.checked_at ? timeAgo(st.checked_at, panel.lang) : panel.t("justNow"))}</dd>
        </dl>
        <div class="sparks">
          <div class="spark">
            <div class="spark-t"><b>${de ? "Latenz" : "Latency"}</b><span>${esc(avgLat)}</span></div>
            ${spark(latHist, "#18d8df", (n) => `${Math.round(n)} ms`, panel.t("empty"))}
          </div>
          <div class="spark">
            <div class="spark-t"><b>${de ? "Durchsatz" : "Throughput"}</b><span>${esc(lastTok)}</span></div>
            ${spark(tokHist, "#d92b6b", (n) => `${Math.round(n)} tok/s`, panel.t("empty"))}
          </div>
        </div>
      </div>
    </div>

    <div class="tiles wide">
      <div class="tile c"><b>${esc(stats.turns ?? turns.length ?? 0)}</b><span>${de ? "Interaktionen" : "Turns"}</span></div>
      <div class="tile"><b>${esc(stats.facts ?? arrOf(s.facts).length ?? 0)}</b><span>${de ? "Fakten" : "Facts"}</span></div>
      <div class="tile m"><b>${esc(stats.triplets ?? arrOf(s.triplets || s.graph).length ?? 0)}</b><span>${de ? "Graph-Tripel" : "Triplets"}</span></div>
      <div class="tile a"><b>${esc(stats.diary ?? arrOf(s.diary).length ?? 0)}</b><span>${de ? "Tagebuch" : "Diary"}</span></div>
      <div class="tile"><b>${esc(stats.tools ?? arrOf(s.tools).length ?? 0)}</b><span>${de ? "Werkzeuge" : "Tools"}</span></div>
      <div class="tile c"><b>${esc(arrOf(panel.draft?.mcp_servers).filter((m) => !m.disabled).length)}</b><span>MCP</span></div>
    </div>

    <div class="cols wide">
      <div class="card">
        <h2>${de ? "Letzte Konversationen" : "Recent Turns"}</h2>
        <div class="feed">
          ${
            turns.length
              ? turns
                  .slice(0, 20)
                  .map((t) => {
                    const cls = t.error ? "error" : t.offline ? "offline" : t.echo ? "echo" : "";
                    return `<div class="turn ${cls}">
                      <div class="meta">
                        <span>${esc(timeAgo(t.ts || t.timestamp, panel.lang))}</span>
                        ${t.device ? `<span class="chip x">${esc(t.device)}</span>` : ""}
                        ${t.model ? `<span class="chip v">${esc(short(t.model, 24))}</span>` : ""}
                        ${t.latency_ms != null ? `<span class="chip">${Math.round(t.latency_ms)} ms</span>` : ""}
                      </div>
                      <div class="q">${esc(strOf(t.user || t.prompt || t.q))}</div>
                      <div class="a">${esc(strOf(t.assistant || t.response || t.a))}</div>
                    </div>`;
                  })
                  .join("")
              : `<div class="empty">${esc(panel.t("empty"))}</div>`
          }
        </div>
      </div>

      <div class="card">
        <h2>${de ? "Schnellaktionen" : "Quick Actions"}</h2>
        <p class="sub">${de ? "Direkte Steuerung für Agent, Modelle und Integration." : "Direct controls for Agent workspace, models, and integration."}</p>
        <div class="act-grid">
          <button type="button" class="act-tile" data-act="toggle-agent">
            <strong>${de ? "KI-Agent öffnen" : "Open AI Agent"}</strong>
            <span>${de ? "Direkter Chat mit Dateien & Vision" : "Direct chat with files & vision"}</span>
          </button>
          <button type="button" class="act-tile" data-act="rescan" ${panel.busy ? "disabled" : ""}>
            <strong>${esc(panel.t("rescan"))}</strong>
            <span>${de ? "Verfügbare LLM-Modelle abrufen" : "Fetch available LLM models"}</span>
          </button>
          <button type="button" class="act-tile" data-act="reload" ${panel.busy ? "disabled" : ""}>
            <strong>${esc(panel.t("reload"))}</strong>
            <span>${de ? "Integration neu initialisieren" : "Reinitialize config entry"}</span>
          </button>
          <button type="button" class="act-tile" data-act="export" ${panel.busy ? "disabled" : ""}>
            <strong>${esc(panel.t("export"))}</strong>
            <span>${de ? "Konfiguration & Wissen sichern" : "Backup settings & knowledge"}</span>
          </button>
        </div>
      </div>
    </div>
  `;
}

export function tabModels(panel) {
  const de = panel.lang === "de";
  const cur = panel.sub.models || "llm";
  const rendered = new Set();

  if (cur === "prompts") {
    const promptKeys = [
      "ai_assistant_name",
      "ai_language",
      "ai_system_prompt",
      "ai_persona_prompt",
      "ai_user_profile",
      "ai_context_prompt",
      "ai_tool_prompt",
      "ai_voice_prompt",
      "ai_custom_instructions"
    ];
    const promptHtml = renderSchemaSubset(
      panel,
      promptKeys,
      ["prompt", "persona", "instruction", "system_message"],
      rendered,
      {
        ai_system_prompt: { rows: 9 },
        ai_persona_prompt: { rows: 7 },
        ai_custom_instructions: { rows: 6 }
      }
    );
    return `
      ${subnav(panel, "models")}
      <div class="card wide">
        <h2>${de ? "Persönlichkeit & System-Prompts" : "Persona & System Prompts"}</h2>
        <p class="sub">${de ? "Steuert Charakter, Antwortstil, Sprache und Systemregeln deines Assistenten." : "Controls character, response style, language, and core instructions."}</p>
        <div class="fields">${promptHtml || `<div class="empty">${esc(panel.t("empty"))}</div>`}</div>
      </div>
    `;
  }

  const modelOpts = {
    ai_model: { models: true },
    ai_fast_model: { models: true },
    ai_vision_model: { models: true },
    ai_embedding_model: { models: true },
    ai_fallback_model: { models: true }
  };

  const connHtml = renderSchemaSubset(
    panel,
    [
      "ai_provider",
      "ai_base_url",
      "ai_api_key",
      "ai_model",
      "ai_fast_model",
      "ai_vision_model",
      "ai_embedding_model",
      "ai_fallback_model",
      "ai_timeout",
      "ai_keep_alive"
    ],
    ["provider", "base_url", "api_key", "_model", "timeout", "keep_alive"],
    rendered,
    modelOpts
  );

  const paramHtml = renderSchemaSubset(
    panel,
    [
      "ai_temperature",
      "ai_top_p",
      "ai_top_k",
      "ai_max_tokens",
      "ai_num_ctx",
      "ai_repeat_penalty",
      "ai_stream",
      "ai_think"
    ],
    ["temperature", "top_p", "top_k", "max_tokens", "num_ctx", "repeat_penalty", "stream", "think"],
    rendered
  );

  return `
    ${subnav(panel, "models")}
    <div class="cols wide">
      <div class="card">
        <h2>
          <span>${de ? "Provider & Modelle" : "Provider & Models"}</span>
          <button type="button" class="btn ghost sm" data-act="rescan" ${panel.busy ? "disabled" : ""}>${esc(panel.t("rescan"))}</button>
        </h2>
        <div class="fields">${connHtml || `<div class="empty">${esc(panel.t("empty"))}</div>`}</div>
      </div>
      <div class="card">
        <h2>${de ? "Inferenz-Parameter" : "Inference Parameters"}</h2>
        <div class="fields">${paramHtml || `<div class="empty">${esc(panel.t("empty"))}</div>`}</div>
      </div>
    </div>
  `;
}

export function tabMemory(panel) {
  const s = panel.state || {};
  const de = panel.lang === "de";
  const cur = panel.sub.memory || "facts";

  if (cur === "diary") {
    const diary = arrOf(s.diary);
    const history = arrOf(s.history || s.recent_turns);
    return `
      ${subnav(panel, "memory")}
      <div class="cols wide">
        <div class="card">
          <h2>
            <span>${de ? "Tagebuch & Konsolidierung" : "Diary & Consolidation"}</span>
            <button type="button" class="btn ghost sm" data-act="diary-run" ${panel.busy ? "disabled" : ""}>${de ? "Jetzt erstellen" : "Run Now"}</button>
          </h2>
          <p class="sub">${de ? "Automatische Tageszusammenfassungen und Langzeit-Reflexionen." : "Automated daily summaries and long-term reflections."}</p>
          <div class="list scroll-list">
            ${
              diary.length
                ? diary
                    .map(
                      (d, idx) => `<div class="item">
                        <div class="grow">
                          <div class="t">
                            <span>${esc(d.date || d.ts || `#${idx + 1}`)}</span>
                            ${d.mood ? `<span class="chip m">${esc(d.mood)}</span>` : ""}
                          </div>
                          <div class="msg">${esc(strOf(d.summary || d.text || d.content))}</div>
                        </div>
                        ${
                          d.id != null
                            ? `<button type="button" class="x" data-act="diary-del" data-id="${esc(d.id)}" title="${esc(panel.t("delete"))}">×</button>`
                            : ""
                        }
                      </div>`
                    )
                    .join("")
                : `<div class="empty">${esc(panel.t("empty"))}</div>`
            }
          </div>
        </div>

        <div class="card">
          <h2>
            <span>${de ? "Kurzzeit-Verlauf" : "Short-Term History"}</span>
            <button type="button" class="btn danger sm" data-act="history-clear" ${panel.busy ? "disabled" : ""}>${esc(panel.t("clear"))}</button>
          </h2>
          <p class="sub">${de ? "Aktueller Gesprächspuffer für den unmittelbaren Kontext." : "Active conversation buffer for immediate context."}</p>
          <div class="list scroll-list">
            ${
              history.length
                ? history
                    .slice(0, 30)
                    .map(
                      (h) => `<div class="item">
                        <div class="grow">
                          <div class="t"><span>${esc(timeAgo(h.ts || h.timestamp, panel.lang))}</span>${h.user_id ? `<span class="chip x">${esc(h.user_id)}</span>` : ""}</div>
                          <div class="msg"><strong>Q:</strong> ${esc(short(h.user || h.q || "", 180))}\n<strong>A:</strong> ${esc(short(h.assistant || h.a || "", 240))}</div>
                        </div>
                      </div>`
                    )
                    .join("")
                : `<div class="empty">${esc(panel.t("empty"))}</div>`
            }
          </div>
        </div>
      </div>
    `;
  }

  if (cur === "settings") {
    const rendered = new Set();
    const memHtml = renderSchemaSubset(
      panel,
      [
        "ai_memory_enabled",
        "ai_memory_auto_extract",
        "ai_memory_top_k",
        "ai_memory_min_score",
        "ai_hybrid_search",
        "ai_bm25_weight",
        "ai_vector_weight",
        "ai_graph_enabled",
        "ai_diary_enabled",
        "ai_diary_hour",
        "ai_short_term_limit"
      ],
      ["memory", "hybrid", "bm25", "vector", "graph", "diary", "short_term"],
      rendered
    );
    return `
      ${subnav(panel, "memory")}
      <div class="cols wide">
        <div class="card">
          <h2>${de ? "Gedächtnis & Suche" : "Memory & Retrieval"}</h2>
          <div class="fields">${memHtml || `<div class="empty">${esc(panel.t("empty"))}</div>`}</div>
        </div>
        ${renderAiCoreCard(panel)}
      </div>
    `;
  }

  // Default subtab: facts & graph
  const fq = strOf(panel.factFilter).toLowerCase().trim();
  const rawFacts = arrOf(s.facts);
  const filteredFacts = fq
    ? rawFacts.filter(
        (f) =>
          strOf(f.fact || f.text).toLowerCase().includes(fq) ||
          strOf(f.owner || f.user).toLowerCase().includes(fq)
      )
    : rawFacts;

  const byOwner = {};
  for (const f of filteredFacts) {
    const owner = strOf(f.owner || f.user, "General");
    (byOwner[owner] ||= []).push(f);
  }

  const gq = strOf(panel.graphFilter).toLowerCase().trim();
  const rawTriplets = arrOf(s.triplets || s.graph);
  const triplets = gq
    ? rawTriplets.filter((tr) =>
        `${tr.subject || tr.s || ""} ${tr.predicate || tr.p || ""} ${tr.object || tr.o || ""}`
          .toLowerCase()
          .includes(gq)
      )
    : rawTriplets;

  return `
    ${subnav(panel, "memory")}
    <div class="cols wide">
      <div class="card">
        <h2>${de ? "Gespeicherte Fakten" : "Stored Facts"} (${filteredFacts.length})</h2>
        <div class="row" style="margin-bottom:10px">
          <input type="text" data-ui="factFilter" value="${esc(strOf(panel.factFilter))}" placeholder="${esc(panel.t("search"))}...">
        </div>
        <div class="scroll-list">
          ${
            Object.keys(byOwner).length
              ? Object.entries(byOwner)
                  .map(
                    ([owner, list]) => `
                      <div class="owner">${esc(owner)} (${list.length})</div>
                      <div class="list">
                        ${list
                          .map(
                            (f) => `<div class="item">
                              <div class="grow">
                                <div class="msg">${esc(strOf(f.fact || f.text))}</div>
                                ${f.ts ? `<div class="t" style="margin:4px 0 0"><span>${esc(timeAgo(f.ts, panel.lang))}</span></div>` : ""}
                              </div>
                              <button type="button" class="x" data-act="fact-del" data-id="${esc(f.id ?? f.fact ?? f.text)}" title="${esc(panel.t("delete"))}">×</button>
                            </div>`
                          )
                          .join("")}
                      </div>
                    `
                  )
                  .join("")
              : `<div class="empty">${esc(panel.t("empty"))}</div>`
          }
        </div>
        <div class="addfact">
          <input type="text" id="new-fact-owner" placeholder="${de ? "Person / Besitzer" : "Owner"}" value="${esc(strOf(panel.newFactOwner, "User"))}">
          <input type="text" id="new-fact-text" placeholder="${de ? "Neuen Fakt eingeben..." : "Enter new fact..."}">
          <button type="button" class="btn" data-act="fact-add">${esc(panel.t("add"))}</button>
        </div>
      </div>

      <div class="card">
        <h2>${de ? "Wissensgraph (Tripel)" : "Knowledge Graph (Triplets)"} (${triplets.length})</h2>
        <div class="row" style="margin-bottom:10px">
          <input type="text" data-ui="graphFilter" value="${esc(strOf(panel.graphFilter))}" placeholder="${esc(panel.t("search"))}...">
        </div>
        <div class="list scroll-list">
          ${
            triplets.length
              ? triplets
                  .slice(0, 80)
                  .map((tr) => {
                    const sub = strOf(tr.subject ?? tr.s);
                    const rel = strOf(tr.predicate ?? tr.p);
                    const obj = strOf(tr.object ?? tr.o);
                    const id = tr.id ?? `${sub}|${rel}|${obj}`;
                    return `<div class="triplet">
                      <div class="tflow">
                        <span class="tnode">${esc(sub)}</span>
                        <span class="trel">${esc(rel)}</span>
                        <span class="tnode">${esc(obj)}</span>
                      </div>
                      <button type="button" class="x" data-act="graph-del" data-id="${esc(id)}" title="${esc(panel.t("delete"))}">×</button>
                    </div>`;
                  })
                  .join("")
              : `<div class="empty">${esc(panel.t("empty"))}</div>`
          }
        </div>
        <div class="addfact" style="grid-template-columns:1fr 1fr 1fr auto">
          <input type="text" id="new-tr-s" placeholder="${de ? "Subjekt" : "Subject"}">
          <input type="text" id="new-tr-p" placeholder="${de ? "Relation" : "Relation"}">
          <input type="text" id="new-tr-o" placeholder="${de ? "Objekt" : "Object"}">
          <button type="button" class="btn" data-act="graph-add">${esc(panel.t("add"))}</button>
        </div>
      </div>
    </div>
  `;
}

export function tabVoice(panel) {
  const s = panel.state || {};
  const de = panel.lang === "de";
  const cur = panel.sub.voice || "pipeline";
  const rendered = new Set();

  if (cur === "tts") {
    const ttsHtml = renderSchemaSubset(
      panel,
      [
        "ai_tts_provider",
        "ai_tts_url",
        "ai_tts_voice",
        "ai_tts_speed",
        "ai_tts_pitch",
        "ai_tts_volume",
        "ai_tts_format"
      ],
      ["tts", "speaker", "voice_id"],
      rendered
    );
    const speakers = arrOf(s.speakers);
    return `
      ${subnav(panel, "voice")}
      <div class="cols wide">
        <div class="card">
          <h2>${de ? "Sprachausgabe (TTS)" : "Text-to-Speech (TTS)"}</h2>
          <div class="fields">${ttsHtml || `<div class="empty">${esc(panel.t("empty"))}</div>`}</div>
        </div>
        <div class="card">
          <h2>${de ? "Stimmprofile & Sprechererkennung" : "Voice Profiles & Speakers"}</h2>
          <p class="sub">${de ? "Erkannte Personen anhand ihrer Stimmmerkmale." : "Recognized household members by voice signature."}</p>
          <div class="people">
            ${
              speakers.length
                ? speakers
                    .map(
                      (sp) => `<div class="person">
                        <div class="head">
                          <div class="avatar">${esc((sp.name || "?").slice(0, 1).toUpperCase())}</div>
                          <div>
                            <strong>${esc(sp.name)}</strong>
                            <div class="small">${sp.samples ?? 0} ${de ? "Samples" : "samples"}</div>
                          </div>
                        </div>
                        <div class="row">
                          <button type="button" class="btn danger sm" data-act="speaker-del" data-name="${esc(sp.name)}">${esc(panel.t("delete"))}</button>
                        </div>
                      </div>`
                    )
                    .join("")
                : `<div class="empty">${esc(panel.t("empty"))}</div>`
            }
          </div>
        </div>
      </div>
    `;
  }

  if (cur === "faces") {
    const camHtml = renderSchemaSubset(
      panel,
      ["ai_camera_entity", "ai_face_recognition", "ai_face_threshold", "ai_greet_faces"],
      ["camera", "face", "vision_entity"],
      rendered
    );
    const faces = arrOf(s.faces);
    return `
      ${subnav(panel, "voice")}
      <div class="cols wide">
        <div class="card">
          <h2>${de ? "Kamera & Gesichtserkennung" : "Camera & Face Recognition"}</h2>
          <div class="fields">${camHtml || `<div class="empty">${esc(panel.t("empty"))}</div>`}</div>
        </div>
        <div class="card">
          <h2>${de ? "Registrierte Gesichter" : "Enrolled Faces"}</h2>
          <div class="people">
            ${
              faces.length
                ? faces
                    .map(
                      (fc) => `<div class="person">
                        <div class="head">
                          <div class="avatar">${esc((fc.name || "?").slice(0, 1).toUpperCase())}</div>
                          <div><strong>${esc(fc.name)}</strong></div>
                        </div>
                        <button type="button" class="btn danger sm" data-act="face-del" data-name="${esc(fc.name)}">${esc(panel.t("delete"))}</button>
                      </div>`
                    )
                    .join("")
                : `<div class="empty">${esc(panel.t("empty"))}</div>`
            }
          </div>
        </div>
      </div>
    `;
  }

  const pipeHtml = renderSchemaSubset(
    panel,
    [
      "ai_wake_word",
      "ai_stt_provider",
      "ai_stt_model",
      "ai_stt_language",
      "ai_vad_enabled",
      "ai_silence_timeout",
      "ai_voice_barge_in",
      "ai_confirm_actions"
    ],
    ["wake", "stt", "vad", "silence", "barge", "voice"],
    rendered
  );

  return `
    ${subnav(panel, "voice")}
    <div class="card wide">
      <h2>${de ? "Assist-Pipeline & Spracherkennung (STT)" : "Assist Pipeline & Speech-to-Text"}</h2>
      <div class="fields">${pipeHtml || `<div class="empty">${esc(panel.t("empty"))}</div>`}</div>
    </div>
  `;
}

export function tabTools(panel) {
  const s = panel.state || {};
  const de = panel.lang === "de";
  const cur = panel.sub.tools || "builtin";

  if (cur === "mcp") {
    const servers = arrOf(panel.draft?.mcp_servers);
    const mcpTools = arrOf(s.mcp_tools);
    return `
      ${subnav(panel, "tools")}
      <div class="card wide">
        <h2>
          <span>${de ? "MCP-Server (Model Context Protocol)" : "MCP Servers (Model Context Protocol)"}</span>
          <div class="row">
            <button type="button" class="btn ghost sm" data-act="mcp-reload" ${panel.busy ? "disabled" : ""}>${esc(panel.t("reload"))}</button>
            <button type="button" class="btn sm" data-act="mcp-add">+ ${esc(panel.t("add"))}</button>
          </div>
        </h2>
        <p class="sub">${de ? "Externe Tool-Server per stdio anbinden. Änderungen werden mit Speichern übernommen." : "Connect external tool servers via stdio. Click Save to apply changes."}</p>
        <div class="cols">
          ${
            servers.length
              ? servers.map((srv, i) => mcpCard(panel, i, srv)).join("")
              : `<div class="empty wide">${esc(panel.t("empty"))}</div>`
          }
        </div>
        ${
          mcpTools.length
            ? `<div style="margin-top:14px">
                <div class="owner">${de ? "Aktive MCP-Werkzeuge" : "Active MCP Tools"} (${mcpTools.length})</div>
                <div class="chips">${mcpTools.map((t) => `<span class="chip">${esc(t.name || t)}</span>`).join("")}</div>
              </div>`
            : ""
        }
      </div>
    `;
  }

  const rendered = new Set();
  const toolFields = renderSchemaSubset(
    panel,
    [
      "ai_tools_enabled",
      "ai_ha_control",
      "ai_web_search",
      "ai_searxng_url",
      "ai_exposed_domains",
      "ai_blocked_entities",
      "ai_confirm_domains"
    ],
    ["tool", "searxng", "exposed", "blocked", "confirm_domain", "web_search", "ha_control"],
    rendered
  );

  const builtin = arrOf(s.builtin_tools || s.tools);
  return `
    ${subnav(panel, "tools")}
    <div class="cols wide">
      <div class="card">
        <h2>${de ? "Werkzeug-Konfiguration" : "Tool Configuration"}</h2>
        <div class="fields">${toolFields || `<div class="empty">${esc(panel.t("empty"))}</div>`}</div>
      </div>
      <div class="card">
        <h2>${de ? "Registrierte Werkzeuge" : "Registered Tools"} (${builtin.length})</h2>
        <div class="list scroll-list">
          ${
            builtin.length
              ? builtin
                  .map(
                    (tl) => `<div class="trow">
                      <div>
                        <div class="tt">${esc(tl.name || tl)}</div>
                        ${tl.description ? `<div class="td">${esc(tl.description)}</div>` : ""}
                      </div>
                      <span class="chip ${tl.enabled === false ? "x" : "g"}">${esc(tl.enabled === false ? panel.t("disabled") : panel.t("enabled"))}</span>
                    </div>`
                  )
                  .join("")
              : `<div class="empty">${esc(panel.t("empty"))}</div>`
          }
        </div>
      </div>
    </div>
  `;
}

export function tabSystem(panel) {
  const s = panel.state || {};
  const de = panel.lang === "de";
  const cur = panel.sub.system || "actions";

  if (cur === "logs") {
    const lvl = strOf(panel.logLevel, "ALL");
    const q = strOf(panel.logFilter).toLowerCase().trim();
    const logs = arrOf(s.logs).filter((l) => {
      const level = strOf(l.level, "INFO").toUpperCase();
      if (lvl !== "ALL" && level !== lvl) return false;
      if (q && !`${level} ${l.logger || ""} ${l.msg || l.message || ""}`.toLowerCase().includes(q)) return false;
      return true;
    });

    return `
      ${subnav(panel, "system")}
      <div class="card wide">
        <h2>
          <span>${de ? "Live-Protokolle" : "Live Logs"} (${logs.length})</span>
          <div class="row">
            <button type="button" class="btn ghost sm" data-act="logs-refresh">${esc(panel.t("refresh"))}</button>
            <button type="button" class="btn danger sm" data-act="logs-clear">${esc(panel.t("clear"))}</button>
          </div>
        </h2>
        <div class="row" style="margin-bottom:10px">
          <select data-ui="logLevel" style="max-width:130px">
            <option value="ALL" ${lvl === "ALL" ? "selected" : ""}>ALL</option>
            <option value="INFO" ${lvl === "INFO" ? "selected" : ""}>INFO</option>
            <option value="WARN" ${lvl === "WARN" ? "selected" : ""}>WARN</option>
            <option value="ERROR" ${lvl === "ERROR" ? "selected" : ""}>ERROR</option>
          </select>
          <input type="text" data-ui="logFilter" value="${esc(strOf(panel.logFilter))}" placeholder="${esc(panel.t("search"))}...">
        </div>
        <div class="logbox">
          ${
            logs.length
              ? logs
                  .map((l) => {
                    const level = strOf(l.level, "INFO").toUpperCase();
                    return `<div class="lline ${esc(level)}">
                      <span class="ts">${esc(strOf(l.ts || l.time))}</span>
                      <span class="tg">[${esc(level)}]</span>
                      <span class="mg">${esc(strOf(l.msg || l.message))}</span>
                    </div>`;
                  })
                  .join("")
              : `<div class="empty">${esc(panel.t("empty"))}</div>`
          }
        </div>
      </div>
    `;
  }

  if (cur === "about") {
    const info = s.info || {};
    return `
      ${subnav(panel, "system")}
      <div class="cols wide">
        <div class="card">
          <h2>${de ? "Integrations-Details" : "Integration Details"}</h2>
          <dl class="kv">
            <dt>Domain</dt><dd>${esc(strOf(info.domain, "ai_plugin"))}</dd>
            <dt>Version</dt><dd>${esc(strOf(info.version || s.status?.version, "—"))}</dd>
            <dt>Entry ID</dt><dd>${esc(strOf(panel.entryId, "—"))}</dd>
            <dt>${de ? "Speicherpfad" : "Storage Path"}</dt><dd>${esc(strOf(info.storage_path, "—"))}</dd>
            <dt>Theme</dt><dd>${esc(panel.theme)}</dd>
          </dl>
        </div>
        <div class="card">
          <h2>${de ? "System-Diagnose" : "System Diagnostics"}</h2>
          <pre class="manifest">${esc(JSON.stringify(info, null, 2))}</pre>
        </div>
      </div>
    `;
  }

  return `
    ${subnav(panel, "system")}
    <div class="card wide">
      <h2>${de ? "Wartung, Backup & Wiederherstellung" : "Maintenance, Backup & Restore"}</h2>
      <p class="sub">${de ? "Exportiere alle Einstellungen, Fakten, Graphen und Tagebucheinträge als JSON-Datei oder spiele ein Backup ein." : "Export all settings, facts, knowledge graph, and diary entries as JSON or restore a backup."}</p>
      <div class="act-grid">
        <button type="button" class="act-tile" data-act="reload" ${panel.busy ? "disabled" : ""}>
          <strong>${esc(panel.t("reload"))}</strong>
          <span>${de ? "Integration und MCP-Server neu starten" : "Restart integration and MCP servers"}</span>
        </button>
        <button type="button" class="act-tile" data-act="reindex" ${panel.busy ? "disabled" : ""}>
          <strong>${de ? "Suchindex neu aufbauen" : "Rebuild Search Index"}</strong>
          <span>${de ? "Vektor- & BM25-Index synchronisieren" : "Synchronize vector & BM25 index"}</span>
        </button>
        <button type="button" class="act-tile" data-act="export" ${panel.busy ? "disabled" : ""}>
          <strong>${esc(panel.t("export"))}</strong>
          <span>${de ? "Vollständiges JSON-Backup herunterladen" : "Download complete JSON backup"}</span>
        </button>
        <button type="button" class="act-tile" data-act="import-trigger" ${panel.busy ? "disabled" : ""}>
          <strong>${esc(panel.t("import"))}</strong>
          <span>${de ? "JSON-Backup auswählen und einspielen" : "Select and restore a JSON backup"}</span>
        </button>
        <button type="button" class="act-tile danger" data-act="history-clear" ${panel.busy ? "disabled" : ""}>
          <strong>${de ? "Kurzzeitverlauf leeren" : "Clear Short-Term History"}</strong>
          <span>${de ? "Löscht nur den temporären Gesprächspuffer" : "Clears only temporary conversation buffer"}</span>
        </button>
        <button type="button" class="act-tile danger" data-act="reset-defaults" ${panel.busy ? "disabled" : ""}>
          <strong>${de ? "Auf Standard zurücksetzen" : "Reset to Defaults"}</strong>
          <span>${de ? "Setzt alle Optionen auf Werkseinstellungen" : "Resets all options to factory defaults"}</span>
        </button>
      </div>
      <input type="file" id="import-file" accept=".json,application/json" style="display:none">
    </div>
  `;
}