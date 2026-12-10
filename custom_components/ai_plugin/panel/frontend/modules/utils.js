/*
 * AI Studio — Shared Constants, Formatters, Markdown & Media Helpers
 */

export const TABS = [
  { id: "studio", label: "Studio", icon: "M12 2l8.66 5v10L12 22l-8.66-5V7z" },
  { id: "aicore", label: "AI Core", icon: "M4 6h16M4 12h16M4 18h16M9 6v12M15 6v12" },
  { id: "model", label: "Model", icon: "M4 4h16v16H4zM9 9h6v6H9z" },
  { id: "dialog", label: "Dialog", icon: "M4 5h16v10H8l-4 4z" },
  { id: "voice", label: "Voice", icon: "M12 3a3 3 0 013 3v6a3 3 0 01-6 0V6a3 3 0 013-3zM5 11a7 7 0 0014 0M12 18v3" },
  { id: "memory", label: "Memory", icon: "M6 3h12v18l-6-4-6 4z" },
  { id: "tools", label: "Tools", icon: "M14 6l4 4-8 8H6v-4zM16 4l4 4" },
];

export const PROMPT_PLACEHOLDERS = [
  "{assistant_name}",
  "{heute}",
  "{speaker_rule}",
  "{existing_knowledge}",
  "{chat_text}",
];

export const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[c]));

export const ago = (iso, isDe) => {
  if (!iso) return "";
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return isDe ? `vor ${Math.round(s)}s` : `${Math.round(s)}s ago`;
  if (s < 3600) return isDe ? `vor ${Math.round(s / 60)}m` : `${Math.round(s / 60)}m ago`;
  if (s < 86400) return isDe ? `vor ${Math.round(s / 3600)}h` : `${Math.round(s / 3600)}h ago`;
  return isDe ? `vor ${Math.round(s / 86400)}d` : `${Math.round(s / 86400)}d ago`;
};

export const when = (iso, isDe) => {
  if (!iso) return "";
  const d = new Date(iso);
  const year = d.getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {};
  return d.toLocaleString(isDe ? "de-DE" : undefined, {
    weekday: "short",
    day: "2-digit",
    month: "short",
    ...year,
    hour: "2-digit",
    minute: "2-digit",
  });
};

export const dateTime = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  const p = (n) => String(n).padStart(2, "0");
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}, ${p(d.getHours())}:${p(d.getMinutes())}`;
};

export const fmtBytes = (bytes) => {
  if (!bytes || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb < 10 ? 1 : 0)} KB`;
  const gb = bytes / (1024 ** 3);
  if (gb >= 1) return `${gb.toFixed(2)} GB`;
  return `${Math.round(bytes / (1024 ** 2))} MB`;
};

export const fmtDur = (sec) => {
  const s = Math.max(0, Math.floor(sec || 0));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${r}s`;
  return `${r}s`;
};

export const parseList = (raw) =>
  String(raw || "")
    .split(/[\n,]+/)
    .map((x) => x.trim())
    .filter(Boolean);

export const icon = (path, size = 17) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;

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

export function renderMarkdown(panel, raw) {
  const src = String(raw || "");
  const parts = [];
  const re = /```([a-zA-Z0-9_+-]*)\n?([\s\S]*?)```/g;
  let last = 0;
  let m;
  while ((m = re.exec(src)) !== null) {
    if (m.index > last) parts.push({ type: "text", val: src.slice(last, m.index) });
    parts.push({ type: "code", lang: m[1] || "code", val: m[2].replace(/\n$/, "") });
    last = re.lastIndex;
  }
  if (last < src.length) parts.push({ type: "text", val: src.slice(last) });

  return parts
    .map((p) => {
      if (p.type === "code") {
        const idx = panel._codeBlocks.push(p.val) - 1;
        return `<div class="codeblk"><div class="codehead"><span>${esc(p.lang)}</span><button type="button" class="btn ghost sm" data-act="copy-code" data-idx="${idx}">${panel._t("Kopieren", "Copy")}</button></div><pre><code>${esc(p.val)}</code></pre></div>`;
      }
      const safe = esc(p.val)
        .replace(/`([^`\n]+)`/g, '<code class="inline">$1</code>')
        .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
        .replace(/\*([^*\n]+)\*/g, "<em>$1</em>");
      return safe
        .split(/\n{2,}/)
        .map((para) => `<p>${para.replace(/\n/g, "<br>")}</p>`)
        .join("");
    })
    .join("");
}

export async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (_e) {
    /* fallback below */
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    document.body.removeChild(ta);
    return true;
  } catch (_e) {
    return false;
  }
}

export function compressImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const makeDataUrl = (maxSide, quality) => {
          let { width: w, height: h } = img;
          if (w > maxSide || h > maxSide) {
            const ratio = Math.min(maxSide / w, maxSide / h);
            w = Math.max(1, Math.round(w * ratio));
            h = Math.max(1, Math.round(h * ratio));
          }
          const c = document.createElement("canvas");
          c.width = w;
          c.height = h;
          c.getContext("2d").drawImage(img, 0, 0, w, h);
          return c.toDataURL("image/jpeg", quality);
        };
        const fullUrl = makeDataUrl(1280, 0.85);
        const thumbUrl = makeDataUrl(320, 0.72);
        resolve({
          mime_type: "image/jpeg",
          data: fullUrl.split(",")[1] || "",
          thumb: thumbUrl,
        });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}