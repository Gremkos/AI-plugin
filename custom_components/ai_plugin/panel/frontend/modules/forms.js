/*
 * AI Studio — Generic Settings Forms, Selectors, Model Scanner & Save Pipeline
 */

import { esc } from "./utils.js";

export function fieldLabel(panel, section, name) {
  const sec = panel._settings && panel._settings[section];
  const f = sec && sec.fields.find((x) => x.name === name);
  return (f && f.label) || name;
}

export function value(panel, sid, name) {
  const e = panel._edits[sid];
  if (e && name in e) return e[name];
  const sec = panel._settings?.[sid];
  return sec ? sec.values[name] : undefined;
}

export function sectionCard(panel, sid, opts = {}) {
  const sec = panel._settings?.[sid];
  if (!sec) return "";
  const fields = sec.fields || [];
  if (!fields.length) return "";
  return `<div class="card ${opts.wide ? "wide" : ""}">
    <h2>${esc(opts.title || sec.title || sid)}</h2>
    ${opts.sub !== undefined ? (opts.sub ? `<div class="sub">${esc(opts.sub)}</div>` : "") : sec.description ? `<div class="sub">${esc(sec.description)}</div>` : ""}
    <div class="fields">${fields.map((f) => renderField(panel, sid, f)).join("")}</div>
    ${opts.after || ""}
  </div>`;
}

export function renderField(panel, sid, f) {
  const v = value(panel, sid, f.name);
  const dirty = panel._edits[sid] && f.name in panel._edits[sid];
  const err = panel._errors[sid] && panel._errors[sid][f.name];
  const sel = f.selector || {};
  const key = Object.keys(sel)[0] || f.type;
  const conf = sel[key] || {};
  const data = `data-s="${esc(sid)}" data-f="${esc(f.name)}"`;
  let control = "";
  let stack = false;

  if (key === "boolean") {
    control = `<label class="switch"><input type="checkbox" ${data} data-k="bool" ${v ? "checked" : ""}><i></i></label>`;
  } else if (key === "number") {
    const min = conf.min ?? 0, max = conf.max ?? 100, step = conf.step ?? 1;
    const unit = conf.unit_of_measurement ? `<span class="unit">${esc(conf.unit_of_measurement)}</span>` : "";
    const val = v === undefined || v === null ? "" : v;
    const range =
      conf.mode === "slider" || max - min <= 10
        ? `<input type="range" ${data} data-k="num" min="${min}" max="${max}" step="${step}" value="${esc(val === "" ? min : val)}">`
        : "";
    control = `<div class="row">${range}<input class="num" type="number" ${data} data-k="num" min="${min}" max="${max}" step="${step}" value="${esc(val)}" placeholder="auto">${unit}</div>`;
  } else if (key === "template" || (key === "text" && conf.multiline)) {
    control = `<textarea ${data} data-k="text" spellcheck="false">${esc(v ?? "")}</textarea>`;
    stack = true;
  } else if (key === "select") {
    const options = (conf.options || []).map((o) => (typeof o === "string" ? { value: o, label: o } : o));
    control = `<select ${data} data-k="text">${options
      .map((o) => `<option value="${esc(o.value)}" ${String(o.value) === String(v) ? "selected" : ""}>${esc(o.label)}</option>`)
      .join("")}</select>`;
  } else if (key === "device") {
    control = devicePicker(panel, sid, f, v, data);
    stack = true;
  } else if (key === "entity") {
    const domains = [].concat((conf.filter && conf.filter[0] && conf.filter[0].domain) || conf.domain || []);
    const ids = Object.keys(panel._hass.states)
      .filter((id) => !domains.length || domains.includes(id.split(".")[0]))
      .sort();
    control = `<select ${data} data-k="text"><option value="">— ${panel._t("keine", "none")} —</option>${ids
      .map((id) => `<option value="${esc(id)}" ${id === v ? "selected" : ""}>${esc((panel._hass.states[id].attributes || {}).friendly_name || id)} · ${esc(id)}</option>`)
      .join("")}</select>`;
  } else {
    const type = conf.type === "password" || f.secret ? "password" : conf.type === "url" ? "url" : "text";
    if (f.secret) {
      const ph = f.is_set
        ? panel._t("•••••••• gespeichert — tippen zum Ersetzen", "•••••••• stored — type to replace")
        : panel._t("nicht gesetzt", "not set");
      control = `<div class="row"><input type="password" autocomplete="new-password" ${data} data-k="text" value="${dirty ? esc(v) : ""}" placeholder="${esc(dirty && v === "" ? panel._t("wird entfernt", "will be removed") : ph)}">
        ${f.is_set ? `<button class="btn ghost sm" data-act="clearsecret" ${data}>${panel._t("Leeren", "Clear")}</button>` : ""}</div>`;
    } else {
      const isModel = sid === "provider" && f.name === "model";
      control = `<div class="combo"><div class="row"><input type="${type}" ${data} data-k="text" value="${esc(v ?? "")}" spellcheck="false">
        ${isModel ? `<button class="btn ghost sm" data-act="modellist" title="${panel._t("Modelle abrufen", "Fetch models")}">${panel._modelOpen ? "▴" : "▾"}</button>` : ""}</div>
        ${isModel && panel._modelOpen ? modelMenu(panel, v) : ""}</div>`;
    }
  }

  return `<div class="field ${stack ? "stack" : ""} ${key === "boolean" ? "bool" : ""} ${dirty ? "dirty" : ""}">
    <label>${esc(f.label)}</label>${control}
    ${f.help ? `<div class="help">${esc(f.help)}</div>` : ""}
    ${err ? `<div class="err">✕ ${esc(err)}</div>` : ""}
  </div>`;
}

export function modelMenu(panel, current) {
  if (panel._modelsError) {
    return `<div class="menu-list"><div class="small" style="color:var(--red);padding:8px">${esc(panel._modelsError)}</div></div>`;
  }
  if (!panel._models) {
    return `<div class="menu-list"><div class="small" style="padding:8px">${panel._t("Lese Modelle…", "Reading models…")}</div></div>`;
  }
  return `<div class="menu-list">${panel._models
    .map((m) => `<button data-act="pickmodel" data-m="${esc(m)}" class="${m === current ? "on" : ""}">${esc(m)}</button>`)
    .join("")}<button data-act="scan" class="rescan">↻ ${panel._t("Liste neu einlesen", "Refresh list")}</button></div>`;
}

export function devicePicker(panel, _sid, _f, v, data) {
  const chosen = new Set(Array.isArray(v) ? v : []);
  const devices = panel._hass.devices || {};
  const entities = panel._hass.entities || {};
  const sat = new Set(
    Object.values(entities)
      .filter((e) => e.entity_id.startsWith("assist_satellite."))
      .map((e) => e.device_id)
  );
  const ids = Object.keys(devices)
    .filter((id) => sat.has(id) || chosen.has(id))
    .sort((a, b) =>
      String(devices[a].name_by_user || devices[a].name).localeCompare(
        String(devices[b].name_by_user || devices[b].name)
      )
    );
  if (!ids.length) {
    return `<div class="small">${panel._t("Keine Sprachsatelliten gefunden.", "No voice satellites found.")}</div>`;
  }
  return `<div class="chips">${ids
    .map((id) => {
      const d = devices[id] || {};
      const on = chosen.has(id);
      return `<button class="chip dev ${on ? "" : "off"}" data-act="devtoggle" ${data} data-id="${esc(id)}">${on ? "◉" : "○"} ${esc(d.name_by_user || d.name || id)}</button>`;
    })
    .join("")}</div>`;
}

export function setEdit(panel, sid, name, val) {
  const orig = panel._settings[sid] ? panel._settings[sid].values[name] : undefined;
  panel._edits[sid] = panel._edits[sid] || {};
  const same =
    JSON.stringify(orig ?? null) === JSON.stringify(val ?? null) ||
    (orig === undefined && val === "");
  const f = panel._settings[sid] && panel._settings[sid].fields.find((x) => x.name === name);
  if (f && f.secret ? val === "" : same) delete panel._edits[sid][name];
  else panel._edits[sid][name] = val;
  if (!Object.keys(panel._edits[sid]).length) delete panel._edits[sid];
  if (sid === "system_fallback" && name === "panel_theme") {
    panel._applyTheme(val, true);
  }
  panel._renderSaveBar();
  panel._renderNav();
}

export async function scanModels(panel) {
  const base = value(panel, "provider", "base_url");
  const key = panel._edits.provider && panel._edits.provider.api_key;
  try {
    const r = await panel._ws(
      "ai_plugin/models",
      key ? { base_url: base, api_key: key } : { base_url: base }
    );
    panel._models = r.models;
    panel._modelsError =
      r.error || (r.models.length ? null : panel._t("Server listet keine Modelle.", "The server lists no models."));
  } catch (err) {
    panel._modelsError = err.message || String(err);
  }
  panel._renderMain();
}

export async function saveAll(panel) {
  panel._busy = true;
  panel._renderSaveBar();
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
  const sections = Object.keys(panel._edits).sort((a, b) => order.indexOf(a) - order.indexOf(b));
  for (const sid of sections) {
    const values = { ...panel._settings[sid].values, ...panel._edits[sid] };
    for (const f of panel._settings[sid].fields) {
      if (f.secret && !(f.name in panel._edits[sid])) delete values[f.name];
    }
    try {
      const r = await panel._ws("ai_plugin/settings/save", {
        section: sid,
        values,
        language: panel._hass.language,
      });
      if (r.saved) {
        delete panel._edits[sid];
        delete panel._errors[sid];
      } else {
        ok = false;
        panel._errors[sid] = r.errors;
        const first = Object.entries(r.errors)[0];
        panel._toast(
          `${panel._settings[sid].title || sid}: ${first ? `${fieldLabel(panel, sid, first[0])} — ${first[1]}` : panel._t("nicht gespeichert", "not saved")}`,
          true
        );
      }
    } catch (err) {
      ok = false;
      panel._toast(err.message || String(err), true);
    }
  }

  if (panel._mcpDirty()) {
    const servers = panel._mcpEdit.map((s) => {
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
      const r = await panel._ws("ai_plugin/mcp/save", { servers });
      if (r.saved) {
        panel._mcpErrors = null;
        panel._mcpEdit = null;
      } else {
        ok = false;
        panel._mcpErrors = r.errors;
        panel._toast(panel._t("MCP-Server nicht gespeichert.", "MCP servers not saved."), true);
      }
    } catch (err) {
      ok = false;
      panel._toast(err.message || String(err), true);
    }
  }

  panel._busy = false;
  if (ok) panel._toast(panel._t("Gespeichert — Integration wird neu geladen…", "Saved — reloading integration…"));
  setTimeout(async () => {
    await panel._loadAll();
  }, 1800);
  panel._render();
}