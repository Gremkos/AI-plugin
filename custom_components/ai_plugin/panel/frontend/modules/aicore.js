/*
 * AI Studio — AI Core / Alice Core Bridge Module
 */

import { esc, timeAgo, strOf } from "./utils.js";
import { field } from "./forms.js";

const AI_CORE_KEYS = [
  "ai_core_enabled",
  "ai_core_url",
  "ai_core_token",
  "ai_core_timeout",
  "ai_core_sync_facts",
  "ai_core_sync_diary",
  "ai_core_push_turns",
  "ai_core_user_id",
  "ai_core_device_id"
];

export function hasAiCoreSchema(panel) {
  const schema = panel.state?.schema || {};
  return AI_CORE_KEYS.some((k) => Boolean(schema[k])) || Boolean(panel.state?.ai_core);
}

export function renderAiCoreCard(panel) {
  const s = panel.state || {};
  const schema = s.schema || {};
  const de = panel.lang === "de";
  const presentKeys = AI_CORE_KEYS.filter((k) => Boolean(schema[k]));
  const core = s.ai_core || {};
  const enabled = Boolean(panel.draft?.ai_core_enabled ?? core.enabled);

  if (!presentKeys.length && !s.ai_core) return "";

  const online = Boolean(core.online || core.connected);
  const statusLabel = !enabled
    ? panel.t("disabled")
    : online
      ? panel.t("online")
      : panel.t("offline");
  const dotClass = !enabled ? "" : online ? "ok" : "bad";

  const fieldsHtml = presentKeys
    .map((k) =>
      field(panel, k, {
        disabled: k !== "ai_core_enabled" && !enabled
      })
    )
    .join("");

  return `<div class="card">
    <h2>
      <span>${de ? "Alice Core / AI-Core Bridge" : "Alice Core / AI-Core Bridge"}</span>
      <span class="pill"><i class="dot ${dotClass}"></i>${esc(statusLabel)}</span>
    </h2>
    <p class="sub">${
      de
        ? "Verbindet Home Assistant mit deinem lokalen Alice-Core-Server für gemeinsames Langzeitgedächtnis, Fakten-Sync und Tagebuch-Abgleich."
        : "Connects Home Assistant to your local Alice Core server for shared long-term memory, fact sync, and diary synchronization."
    }</p>

    ${
      s.ai_core
        ? `<dl class="kv" style="margin-bottom:12px">
            <dt>Endpoint</dt><dd>${esc(strOf(core.url || panel.draft?.ai_core_url, "—"))}</dd>
            <dt>${de ? "Status" : "Status"}</dt><dd>${esc(strOf(core.status || statusLabel))}${core.latency_ms != null ? ` (${Math.round(core.latency_ms)} ms)` : ""}</dd>
            ${core.version ? `<dt>Version</dt><dd>${esc(core.version)}</dd>` : ""}
            ${core.facts_count != null ? `<dt>${de ? "Remote-Fakten" : "Remote Facts"}</dt><dd>${esc(core.facts_count)}</dd>` : ""}
            ${core.last_sync ? `<dt>${de ? "Letzter Sync" : "Last Sync"}</dt><dd>${esc(timeAgo(core.last_sync, panel.lang))}</dd>` : ""}
          </dl>`
        : ""
    }

    ${core.error ? `<div class="notice red" style="margin-bottom:12px">${esc(core.error)}</div>` : ""}

    ${fieldsHtml ? `<div class="fields">${fieldsHtml}</div>` : ""}

    <div class="act-grid" style="margin-top:12px">
      <button type="button" class="act-tile" data-act="aicore-ping" ${!enabled || panel.busy ? "disabled" : ""}>
        <strong>${de ? "Verbindung testen" : "Test Connection"}</strong>
        <span>${de ? "Erreichbarkeit & Latenz prüfen" : "Check reachability & latency"}</span>
      </button>
      <button type="button" class="act-tile" data-act="aicore-sync" ${!enabled || panel.busy ? "disabled" : ""}>
        <strong>${de ? "Jetzt synchronisieren" : "Sync Now"}</strong>
        <span>${de ? "Fakten & Tagebuch abgleichen" : "Sync facts & diary entries"}</span>
      </button>
    </div>
  </div>`;
}

export async function handleAiCoreAction(panel, act) {
  const de = panel.lang === "de";
  panel.busy = true;
  panel.render();
  try {
    if (act === "aicore-ping") {
      const res = await panel._ws("ai_plugin/ai_core/ping", {
        url: panel.draft?.ai_core_url || "",
        token: panel.draft?.ai_core_token || ""
      });
      const ms = res?.latency_ms != null ? ` (${Math.round(res.latency_ms)} ms)` : "";
      panel.toast(
        res?.ok !== false
          ? `${de ? "Alice Core erreichbar" : "Alice Core reachable"}${ms}`
          : res?.error || (de ? "Alice Core nicht erreichbar" : "Alice Core unreachable"),
        res?.ok === false
      );
      await panel.loadState(true);
      return true;
    }

    if (act === "aicore-sync") {
      const res = await panel._ws("ai_plugin/ai_core/sync", {});
      panel.toast(
        res?.message || (de ? "Synchronisation abgeschlossen." : "Synchronization completed."),
        res?.ok === false
      );
      await panel.loadState(true);
      return true;
    }
  } catch (err) {
    panel.toast(err?.message || String(err), true);
    return true;
  } finally {
    panel.busy = false;
    panel.render();
  }
  return false;
}