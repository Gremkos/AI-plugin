/*
 * AI Studio — Generic Home Assistant Schema & Form Renderer
 */

import { esc } from "./utils.js";

export const formMethods = {
  _fieldLabel(section, name) {
    const sec = this._settings && this._settings[section];
    const f = sec && sec.fields.find((x) => x.name === name);
    return (f && f.label) || name;
  },

  _sectionCard(sid, opts = {}) {
    const sec = this._settings?.[sid];
    if (!sec) return "";
    const fields = sec.fields || [];
    if (!fields.length) return "";
    return `<div class="card ${opts.wide ? "wide" : ""}">
      <h2>${esc(opts.title || sec.title || sid)}</h2>
      ${opts.sub !== undefined ? (opts.sub ? `<div class="sub">${esc(opts.sub)}</div>` : "") : sec.description ? `<div class="sub">${esc(sec.description)}</div>` : ""}
      <div class="fields">${fields.map((f) => this._field(sid, f)).join("")}</div>
      ${opts.after || ""}
    </div>`;
  },

  _value(sid, name) {
    const e = this._edits[sid];
    if (e && name in e) return e[name];
    const sec = this._settings?.[sid];
    return sec ? sec.values[name] : undefined;
  },

  _field(sid, f) {
    const v = this._value(sid, f.name);
    const dirty = this._edits[sid] && f.name in this._edits[sid];
    const err = this._errors[sid] && this._errors[sid][f.name];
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
      control = this._devicePicker(sid, f, v, data);
      stack = true;
    } else if (key === "entity") {
      const domains = [].concat((conf.filter && conf.filter[0] && conf.filter[0].domain) || conf.domain || []);
      const ids = Object.keys(this._hass.states)
        .filter((id) => !domains.length || domains.includes(id.split(".")[0]))
        .sort();
      control = `<select ${data} data-k="text"><option value="">— ${this._t("keine", "none")} —</option>${ids
        .map((id) => `<option value="${esc(id)}" ${id === v ? "selected" : ""}>${esc((this._hass.states[id].attributes || {}).friendly_name || id)} · ${esc(id)}</option>`)
        .join("")}</select>`;
    } else {
      const type = conf.type === "password" || f.secret ? "password" : conf.type === "url" ? "url" : "text";
      if (f.secret) {
        const ph = f.is_set
          ? this._t("•••••••• gespeichert — tippen zum Ersetzen", "•••••••• stored — type to replace")
          : this._t("nicht gesetzt", "not set");
        control = `<div class="row"><input type="password" autocomplete="new-password" ${data} data-k="text" value="${dirty ? esc(v) : ""}" placeholder="${esc(dirty && v === "" ? this._t("wird entfernt", "will be removed") : ph)}">
          ${f.is_set ? `<button class="btn ghost sm" data-act="clearsecret" ${data}>${this._t("Leeren", "Clear")}</button>` : ""}</div>`;
      } else {
        const isModel = sid === "provider" && f.name === "model";
        control = `<div class="combo"><div class="row"><input type="${type}" ${data} data-k="text" value="${esc(v ?? "")}" spellcheck="false">
          ${isModel ? `<button class="btn ghost sm" data-act="modellist" title="${this._t("Modelle abrufen", "Fetch models")}">${this._modelOpen ? "▴" : "▾"}</button>` : ""}</div>
          ${isModel && this._modelOpen ? this._modelMenu(v) : ""}</div>`;
      }
    }

    return `<div class="field ${stack ? "stack" : ""} ${key === "boolean" ? "bool" : ""} ${dirty ? "dirty" : ""}">
      <label>${esc(f.label)}</label>${control}
      ${f.help ? `<div class="help">${esc(f.help)}</div>` : ""}
      ${err ? `<div class="err">✕ ${esc(err)}</div>` : ""}
    </div>`;
  },

  _modelMenu(current) {
    if (this._modelsError) return `<div class="menu-list"><div class="small" style="color:var(--red);padding:8px">${esc(this._modelsError)}</div></div>`;
    if (!this._models) return `<div class="menu-list"><div class="small" style="padding:8px">${this._t("Lese Modelle…", "Reading models…")}</div></div>`;
    return `<div class="menu-list">${this._models
      .map((m) => `<button data-act="pickmodel" data-m="${esc(m)}" class="${m === current ? "on" : ""}">${esc(m)}</button>`)
      .join("")}<button data-act="scan" class="rescan">↻ ${this._t("Liste neu einlesen", "Refresh list")}</button></div>`;
  },

  _devicePicker(sid, _f, v, data) {
    const chosen = new Set(Array.isArray(v) ? v : []);
    const devices = this._hass.devices || {};
    const entities = this._hass.entities || {};
    const sat = new Set(Object.values(entities).filter((e) => e.entity_id.startsWith("assist_satellite.")).map((e) => e.device_id));
    const ids = Object.keys(devices)
      .filter((id) => sat.has(id) || chosen.has(id))
      .sort((a, b) => String(devices[a].name_by_user || devices[a].name).localeCompare(String(devices[b].name_by_user || devices[b].name)));
    if (!ids.length) return `<div class="small">${this._t("Keine Sprachsatelliten gefunden.", "No voice satellites found.")}</div>`;
    return `<div class="chips">${ids
      .map((id) => {
        const d = devices[id] || {};
        const on = chosen.has(id);
        return `<button class="chip dev ${on ? "" : "off"}" data-act="devtoggle" ${data} data-id="${esc(id)}">${on ? "◉" : "○"} ${esc(d.name_by_user || d.name || id)}</button>`;
      })
      .join("")}</div>`;
  },
};