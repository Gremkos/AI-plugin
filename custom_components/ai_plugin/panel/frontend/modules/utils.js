/*
 * AI Studio — Shared Constants & Pure Utilities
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