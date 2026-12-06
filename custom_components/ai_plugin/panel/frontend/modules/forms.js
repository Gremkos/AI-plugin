/*
 * AI Studio — Schema-Driven Form Controls, MCP Server Cards & Sub-Navigation
 */

import { SUBTABS, esc, deepEq, strOf, arrOf, labelFor } from "./utils.js";

export function numBox(panel, key, val, meta, min, max, step, unit, disabled) {
  const v = val ?? meta?.min ?? min ?? 0;
  return `<div class="row">
    <input type="range" data-k="${key}" min="${min}" max="${max}" step="${step}" value="${v}" ${disabled ? "disabled" : ""}>
    <input class="num" type="number" data-k="${key}" min="${min}" max="${max}" step="${step}" value="${v}" ${disabled ? "disabled" : ""}>
    ${unit ? `<span class="unit">${esc(unit)}</span>` : ""}
  </div>`;
}

export function field(panel, key, opts = {}) {
  const s = panel.state;
  const spec = s?.schema?.[key];
  if (!spec) return "";

  const val = panel.draft[key];
  const dirty = !deepEq(val, panel.saved[key]);
  const err = panel.errors[key];
  const label = opts.label || labelFor(s, key);
  const help = opts.help !== undefined ? opts.help : (s.help?.[key] || "");
  const disabled = Boolean(opts.disabled);

  if (spec.type === "bool") {
    return `<div class="field bool ${dirty ? "dirty" : ""}">
      <label>${esc(label)}</label>
      <label class="switch ${opts.mag ? "mag" : ""}">
        <input type="checkbox" data-k="${key}" ${val ? "checked" : ""} ${disabled ? "disabled" : ""}>
        <i></i>
      </label>
      ${help ? `<div class="help">${esc(help)}</div>` : ""}
      ${err ? `<div class="err">${esc(err)}</div>` : ""}
    </div>`;
  }

  let ctrl = "";
  if (spec.type === "select") {
    const rawOpts = spec.options || [];
    const options = rawOpts.map((o) =>
      Array.isArray(o) ? o : [o, s.option_labels?.[key]?.[o] || o]
    );
    ctrl = `<select data-k="${key}" ${disabled ? "disabled" : ""}>
      ${options
        .map(([ov, ol]) => `<option value="${esc(ov)}" ${String(val) === String(ov) ? "selected" : ""}>${esc(ol)}</option>`)
        .join("")}
    </select>`;
  } else if (spec.type === "int" || spec.type === "float") {
    ctrl = numBox(
      panel,
      key,
      val,
      spec,
      spec.min ?? 0,
      spec.max ?? 100,
      spec.step ?? (spec.type === "int" ? 1 : 0.05),
      spec.unit || "",
      disabled
    );
  } else if (spec.type === "multi") {
    ctrl = `<textarea data-k="${key}" rows="${opts.rows || 6}" placeholder="${esc(opts.placeholder || "")}" ${disabled ? "disabled" : ""}>${esc(strOf(val))}</textarea>`;
  } else if (spec.type === "list") {
    ctrl = `<textarea data-k="${key}" data-list="1" rows="${opts.rows || 4}" placeholder="${esc(opts.placeholder || "One item per line")}" ${disabled ? "disabled" : ""}>${esc(arrOf(val).join("\n"))}</textarea>`;
  } else if (spec.type === "password") {
    const shown = Boolean(panel.revealed[key]);
    ctrl = `<div class="row">
      <input type="${shown ? "text" : "password"}" data-k="${key}" value="${esc(strOf(val))}" placeholder="${esc(opts.placeholder || "")}" autocomplete="off" ${disabled ? "disabled" : ""}>
      <button class="btn ghost sm" type="button" data-act="reveal" data-k="${key}">${shown ? "Hide" : "Show"}</button>
    </div>`;
  } else if (opts.models) {
    const models = s.models || [];
    const q = strOf(val).toLowerCase().trim();
    const filtered = q && panel.modelFilter ? models.filter((m) => m.toLowerCase().includes(q)) : models;
    const open = panel.modelOpen === key;
    ctrl = `<div class="combo">
      <div class="row">
        <input type="text" data-k="${key}" data-combo="${key}" value="${esc(strOf(val))}" placeholder="${esc(opts.placeholder || "")}" ${disabled ? "disabled" : ""}>
        <button class="btn ghost sm" type="button" data-act="combo" data-k="${key}" ${disabled ? "disabled" : ""}>▾</button>
      </div>
      ${
        open
          ? `<div class="menu-list">
              ${
                filtered.length
                  ? filtered
                      .map(
                        (m) =>
                          `<button type="button" class="${m === val ? "on" : ""}" data-model-pick="${key}" data-val="${esc(m)}">${esc(m)}</button>`
                      )
                      .join("")
                  : `<div class="empty" style="padding:8px">${esc(panel.t("empty"))}</div>`
              }
              <button type="button" class="rescan" data-act="rescan">${esc(panel.t("rescan"))}</button>
            </div>`
          : ""
      }
    </div>`;
  } else {
    ctrl = `<input type="text" data-k="${key}" value="${esc(strOf(val))}" placeholder="${esc(opts.placeholder || "")}" ${disabled ? "disabled" : ""}>`;
  }

  const stack = spec.type === "multi" || spec.type === "list" || opts.stack;
  return `<div class="field ${stack ? "stack" : ""} ${dirty ? "dirty" : ""}">
    <label>${esc(label)}</label>
    ${ctrl}
    ${help ? `<div class="help">${esc(help)}</div>` : ""}
    ${err ? `<div class="err">${esc(err)}</div>` : ""}
  </div>`;
}

export function mcpCard(panel, idx, srv) {
  const env = srv.env || {};
  const envKeys = Object.keys(env);
  const argsStr = Array.isArray(srv.args) ? srv.args.join(" ") : strOf(srv.args);
  return `<div class="server">
    <div class="top">
      <label class="switch" title="${esc(panel.t("enabled"))}">
        <input type="checkbox" data-mcp="${idx}" data-f="disabled" ${!srv.disabled ? "checked" : ""}>
        <i></i>
      </label>
      <div class="grow"><strong>${esc(srv.command || `Server #${idx + 1}`)}</strong></div>
      <button class="x" type="button" data-act="mcp-del" data-i="${idx}" title="${esc(panel.t("delete"))}">×</button>
    </div>
    <div class="form-grid">
      <div class="fg">
        <label>Command</label>
        <input type="text" data-mcp="${idx}" data-f="command" value="${esc(strOf(srv.command))}" placeholder="npx / uvx / python">
      </div>
      <div class="fg">
        <label>Args</label>
        <input type="text" data-mcp="${idx}" data-f="args" value="${esc(argsStr)}" placeholder="-y @modelcontextprotocol/server-...">
      </div>
      <div class="fg full">
        <label>
          <span>Environment</span>
          <button class="btn ghost sm" type="button" data-act="env-add" data-i="${idx}">+ Env</button>
        </label>
        <div class="list">
          ${
            envKeys.length
              ? envKeys
                  .map(
                    (ek) => `<div class="envrow">
                      <input type="text" data-env="${idx}" data-ek="${esc(ek)}" data-part="k" value="${esc(ek)}" placeholder="KEY">
                      <input type="text" data-env="${idx}" data-ek="${esc(ek)}" data-part="v" value="${esc(strOf(env[ek]))}" placeholder="VALUE">
                      <button class="x" type="button" data-act="env-del" data-i="${idx}" data-ek="${esc(ek)}">×</button>
                    </div>`
                  )
                  .join("")
              : `<div class="small">${esc(panel.t("empty"))}</div>`
          }
        </div>
      </div>
    </div>
  </div>`;
}

export function subnav(panel, tabId) {
  const list = SUBTABS[tabId] || [];
  if (!list.length) return "";
  const cur = panel.sub[tabId] || list[0].id;
  return `<div class="subtabs">
    ${list
      .map(
        (st) =>
          `<button type="button" class="subtab ${cur === st.id ? "on" : ""}" data-sub="${st.id}" data-tab="${tabId}">${esc(st.label[panel.lang] || st.label.en)}</button>`
      )
      .join("")}
  </div>`;
}