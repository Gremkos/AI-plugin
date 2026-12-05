/*
 * AI Studio — Unified Control Center & Persistent Agent for AI Plugin & AI Core
 *
 * Plain build-free Web Component for Home Assistant's sidebar.
 * Talks exclusively to admin-only `ai_plugin/*` websocket commands.
 * Secrets (including ADMIN_API_KEY) never leave Home Assistant.
 * Automatically adapts UI strings to German (de*) or English (default).
 */

const TABS = [
  { id: "studio", label: "Studio", icon: "M12 2l8.66 5v10L12 22l-8.66-5V7z" },
  { id: "aicore", label: "AI Core", icon: "M4 6h16M4 12h16M4 18h16M9 6v12M15 6v12" },
  { id: "model", label: "Model", icon: "M4 4h16v16H4zM9 9h6v6H9z" },
  { id: "dialog", label: "Dialog", icon: "M4 5h16v10H8l-4 4z" },
  { id: "voice", label: "Voice", icon: "M12 3a3 3 0 013 3v6a3 3 0 01-6 0V6a3 3 0 013-3zM5 11a7 7 0 0014 0M12 18v3" },
  { id: "memory", label: "Memory", icon: "M6 3h12v18l-6-4-6 4z" },
  { id: "tools", label: "Tools", icon: "M14 6l4 4-8 8H6v-4zM16 4l4 4" },
];

const PROMPT_PLACEHOLDERS = [
  "{heute}",
  "{speaker_rule}",
  "{existing_knowledge}",
  "{chat_text}",
];

const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[c]));

const ago = (iso, isDe) => {
  if (!iso) return "";
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return isDe ? `vor ${Math.round(s)}s` : `${Math.round(s)}s ago`;
  if (s < 3600) return isDe ? `vor ${Math.round(s / 60)}m` : `${Math.round(s / 60)}m ago`;
  if (s < 86400) return isDe ? `vor ${Math.round(s / 3600)}h` : `${Math.round(s / 3600)}h ago`;
  return isDe ? `vor ${Math.round(s / 86400)}d` : `${Math.round(s / 86400)}d ago`;
};

const when = (iso, isDe) => {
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

const dateTime = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  const p = (n) => String(n).padStart(2, "0");
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}, ${p(d.getHours())}:${p(d.getMinutes())}`;
};

const fmtBytes = (bytes) => {
  if (!bytes || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb < 10 ? 1 : 0)} KB`;
  const gb = bytes / (1024 ** 3);
  if (gb >= 1) return `${gb.toFixed(2)} GB`;
  return `${Math.round(bytes / (1024 ** 2))} MB`;
};

const fmtDur = (sec) => {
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

const parseList = (raw) =>
  String(raw || "")
    .split(/[\n,]+/)
    .map((x) => x.trim())
    .filter(Boolean);

const icon = (path, size = 17) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;

const STYLE = `
:host {
  /* === AI Studio Glass Design Tokens === */
  --bg-teal: #0b414d;
  --bg-deep: #14172b;
  --bg-violet: #23153c;
  --bg-plum: #5a1c3f;

  --glass: rgba(15, 22, 36, 0.58);
  --glass-hi: rgba(20, 29, 48, 0.78);
  --glass-dark: rgba(8, 12, 22, 0.68);
  --line: rgba(255, 255, 255, 0.11);
  --line-hi: rgba(24, 216, 223, 0.38);

  --cyan: #18d8df;
  --cyan-dim: rgba(24, 216, 223, 0.16);
  --magenta: #d92b6b;
  --magenta-hi: #ff6ca4;
  --magenta-dim: rgba(217, 43, 107, 0.18);
  --violet: #a290ff;
  --lime: #2fe68a;
  --lime-dim: rgba(47, 230, 138, 0.16);
  --amber: #ffbe3d;
  --amber-dim: rgba(255, 190, 61, 0.16);
  --red: #ff5668;
  --red-dim: rgba(255, 86, 104, 0.18);

  --text: #f2f6fb;
  --muted: #9eb0c9;
  --dim: #6f829e;
  --mono: "Cascadia Code", "Fira Code", Consolas, ui-monospace, monospace;
  --sans: "Segoe UI", system-ui, -apple-system, BlinkMacSystemFont, sans-serif;

  display: block;
  height: 100vh;
  height: 100dvh;
  overflow-y: auto;
  overflow-x: hidden;
  color: var(--text);
  font-family: var(--sans);
  font-size: 14px;
  line-height: 1.45;
  -webkit-font-smoothing: antialiased;
  background:
    radial-gradient(circle at 10% 8%, rgba(24, 216, 223, 0.25) 0%, transparent 42%),
    radial-gradient(circle at 90% 14%, rgba(217, 43, 107, 0.32) 0%, transparent 46%),
    radial-gradient(circle at 38% 92%, rgba(57, 29, 108, 0.55) 0%, transparent 55%),
    linear-gradient(135deg, var(--bg-teal) 0%, var(--bg-deep) 44%, var(--bg-violet) 72%, var(--bg-plum) 100%);
  background-attachment: fixed;
}
* { box-sizing: border-box; }
::-webkit-scrollbar { width: 8px; height: 8px; }
::-webkit-scrollbar-track { background: rgba(0, 0, 0, 0.16); }
::-webkit-scrollbar-thumb { background: rgba(255, 255, 255, 0.18); border-radius: 99px; }
::-webkit-scrollbar-thumb:hover { background: rgba(24, 216, 223, 0.45); }

.page-wrap { max-width: 1360px; margin: 0 auto; padding: 16px 20px 120px; }
:host([agent-mode]) .page-wrap { padding-bottom: 16px; }
:host([agent-mode]) nav { display: none; }
:host([agent-mode]) main { margin-top: 0; }

/* Header */
header {
  display: flex; align-items: center; gap: 10px; flex-wrap: wrap;
  padding: 12px 18px; margin-bottom: 14px;
  background: var(--glass); backdrop-filter: blur(18px); -webkit-backdrop-filter: blur(18px);
  border: 1px solid var(--line); border-radius: 18px;
}
.menu { display: none; background: none; border: 0; color: var(--text); padding: 6px; cursor: pointer; }
:host([narrow]) .menu { display: inline-flex; }
.brand-mark {
  width: 40px; height: 40px; border-radius: 12px; flex: none;
  background: linear-gradient(135deg, var(--cyan), var(--magenta));
  display: grid; place-items: center; font-weight: 800; font-size: 16px; color: #08101a;
  box-shadow: 0 0 18px rgba(24, 216, 223, 0.3); user-select: none;
}
.brand h1 { margin: 0; font-size: 18px; font-weight: 700; letter-spacing: 1.5px; text-transform: uppercase; }
.brand small { display: block; font-size: 11.5px; color: var(--muted); font-family: var(--mono); }
.hspace { flex: 1; }
select.entry { max-width: 210px; width: auto; }

/* Pills */
.pill {
  display: inline-flex; align-items: center; gap: 7px; padding: 5px 11px; border-radius: 999px;
  font-family: var(--mono); font-size: 11px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase;
  border: 1px solid var(--line); background: rgba(255, 255, 255, 0.06); color: var(--text); white-space: nowrap;
}
button.pill.theme-btn,
button.pill.agent-btn {
  cursor: pointer; transition: all 0.16s ease;
}
button.pill.theme-btn:hover,
button.pill.agent-btn:hover {
  border-color: var(--line-hi);
  background: var(--cyan-dim);
  color: var(--cyan);
}
button.pill.agent-btn.on {
  color: #fff;
  background: linear-gradient(135deg, rgba(217, 43, 107, 0.88), rgba(154, 30, 86, 0.9));
  border-color: rgba(255, 130, 178, 0.55);
  box-shadow: 0 0 14px rgba(217, 43, 107, 0.38);
}
.dot { width: 7px; height: 7px; border-radius: 50%; background: var(--muted); }
.dot.ok { background: var(--lime); box-shadow: 0 0 8px var(--lime); }
.dot.cyan { background: var(--cyan); box-shadow: 0 0 8px var(--cyan); }
.dot.warn { background: var(--amber); box-shadow: 0 0 8px var(--amber); }
.dot.bad { background: var(--red); box-shadow: 0 0 8px var(--red); }

/* Navigation */
nav {
  display: flex; gap: 6px; padding: 6px; border-radius: 16px;
  background: rgba(10, 14, 26, 0.68); backdrop-filter: blur(18px); -webkit-backdrop-filter: blur(18px);
  border: 1px solid var(--line); position: sticky; top: 8px; z-index: 10;
  overflow-x: auto; scrollbar-width: none;
}
nav button {
  flex: 1 0 auto; display: inline-flex; align-items: center; justify-content: center; gap: 8px;
  background: transparent; border: 1px solid transparent; color: var(--muted);
  padding: 9px 14px; border-radius: 11px; cursor: pointer;
  font-family: var(--sans); font-size: 12.5px; font-weight: 600; letter-spacing: 0.04em;
  transition: all 0.16s ease; white-space: nowrap;
}
nav button:hover { color: var(--text); background: rgba(255, 255, 255, 0.07); }
nav button.on {
  color: #fff;
  background: linear-gradient(135deg, rgba(217, 43, 107, 0.82), rgba(154, 30, 86, 0.85));
  border-color: rgba(255, 130, 178, 0.45);
  box-shadow: 0 4px 16px rgba(217, 43, 107, 0.32);
}
nav .badge { width: 7px; height: 7px; border-radius: 50%; background: var(--cyan); }

/* Layout */
main { margin-top: 16px; display: grid; gap: 16px; }
.cols { display: grid; gap: 16px; grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; }
.cols-3 { display: grid; gap: 16px; grid-template-columns: repeat(3, minmax(0, 1fr)); align-items: start; }
@media (max-width: 1080px) { .cols-3 { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 860px) { .cols, .cols-3 { grid-template-columns: minmax(0, 1fr); } }
.wide { grid-column: 1 / -1; }

.card {
  position: relative; border-radius: 18px; padding: 18px; min-width: 0; container-type: inline-size;
  background: var(--glass); backdrop-filter: blur(18px); -webkit-backdrop-filter: blur(18px);
  border: 1px solid var(--line); box-shadow: 0 14px 36px -26px rgba(0, 0, 0, 0.85);
}
.card::before {
  content: ""; position: absolute; left: 18px; right: 18px; top: -1px; height: 1px;
  background: linear-gradient(90deg, transparent, var(--cyan), transparent); opacity: 0.28;
}
.card h2 {
  margin: 0 0 6px; font-size: 12.5px; font-weight: 700; letter-spacing: 0.12em;
  text-transform: uppercase; color: var(--cyan); display: flex; align-items: center; gap: 10px;
}
.card h2::after { content: ""; flex: 1; height: 1px; background: linear-gradient(90deg, rgba(24,216,223,0.3), transparent); }
.card .sub { color: var(--muted); font-size: 12.5px; line-height: 1.48; margin: 2px 0 12px; white-space: pre-line; }

/* Subtabs */
.subtabs { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 4px; }
.subtab {
  padding: 7px 14px; border-radius: 999px; border: 1px solid var(--line);
  background: rgba(255, 255, 255, 0.05); color: var(--muted);
  font-size: 12.5px; font-weight: 600; cursor: pointer; transition: 0.16s;
}
.subtab:hover { color: var(--text); border-color: rgba(255, 255, 255, 0.22); }
.subtab.on { background: var(--cyan-dim); border-color: rgba(24, 216, 223, 0.55); color: var(--cyan); }

/* Hero & Sparks */
.big { font-size: 20px; font-weight: 700; margin: 4px 0 8px; word-break: break-word; }
.linkhead { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 4px; }
.linkhead b { font-family: var(--mono); font-size: 12px; letter-spacing: 0.1em; text-transform: uppercase; }
.linkgrid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 290px); gap: 16px; align-items: start; }
@container (max-width: 620px) { .linkgrid { grid-template-columns: minmax(0, 1fr); } }
.sparks { display: grid; gap: 10px; }
.spark { padding: 10px 12px; border-radius: 12px; background: rgba(7, 11, 20, 0.5); border: 1px solid var(--line); }
.spark-t { font-family: var(--mono); font-size: 10.5px; text-transform: uppercase; color: var(--muted); display: flex; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin-bottom: 5px; }
.spark-t span { text-transform: none; color: var(--text); }
.spark svg { display: block; width: 100%; height: 48px; }
.kv { display: grid; grid-template-columns: auto 1fr; gap: 6px 14px; font-family: var(--mono); font-size: 12px; margin: 0; }
.kv dt { color: var(--muted); text-transform: uppercase; font-size: 10.5px; padding-top: 2px; }
.kv dd { margin: 0; color: var(--text); word-break: break-word; }

/* KPI Tiles */
.tiles { display: grid; gap: 10px; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); }
.tile {
  border-radius: 14px; padding: 13px; background: var(--glass); border: 1px solid var(--line);
  backdrop-filter: blur(14px);
}
.tile b { display: block; font-size: 20px; font-weight: 700; font-family: var(--mono); color: var(--text); }
.tile span { font-size: 10.5px; letter-spacing: 0.12em; color: var(--muted); text-transform: uppercase; }
.tile.c b { color: var(--cyan); }
.tile.a b { color: var(--amber); }
.tile.m b { color: var(--magenta-hi); }

/* Action Grid */
.act-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
@container (max-width: 440px) { .act-grid { grid-template-columns: 1fr; } }
.act-tile {
  display: flex; flex-direction: column; align-items: flex-start; gap: 3px;
  padding: 10px 12px; border-radius: 12px; border: 1px solid var(--line);
  background: rgba(7, 11, 20, 0.48); color: var(--text); cursor: pointer; text-align: left;
  transition: 0.16s;
}
.act-tile:hover:not(:disabled) { border-color: var(--line-hi); background: rgba(24, 216, 223, 0.1); }
.act-tile.danger:hover:not(:disabled) { border-color: rgba(255, 86, 104, 0.6); background: var(--red-dim); }
.act-tile strong { font-size: 12.5px; }
.act-tile span { font-size: 11px; color: var(--muted); }

/* Bars & Feed */
.bars { display: grid; gap: 8px; }
.bar { display: grid; grid-template-columns: 140px 1fr 38px; gap: 10px; align-items: center; font-family: var(--mono); font-size: 12px; }
.bar .track { height: 6px; border-radius: 6px; background: rgba(255, 255, 255, 0.08); overflow: hidden; }
.bar .fill { height: 100%; border-radius: 6px; background: var(--cyan); }
.bar.amber .fill { background: var(--amber); }
.bar em { font-style: normal; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.feed { display: grid; gap: 9px; max-height: 520px; overflow: auto; padding-right: 4px; }
.turn { border-left: 3px solid var(--cyan); padding: 9px 12px; background: rgba(7, 11, 20, 0.5); border-radius: 0 12px 12px 0; }
.turn.echo { border-color: var(--dim); opacity: 0.7; }
.turn.offline { border-color: var(--amber); }
.turn.error { border-color: var(--red); }
.turn .meta { display: flex; flex-wrap: wrap; gap: 7px; align-items: center; font-family: var(--mono); font-size: 11px; color: var(--muted); }
.turn .q { margin: 5px 0 2px; color: #fff; font-weight: 500; }
.turn .a { color: var(--text); opacity: 0.88; font-size: 13px; }
.turn .a::before { content: "↳ "; color: var(--cyan); }

/* Chips */
.chips { display: flex; flex-wrap: wrap; gap: 6px; min-width: 0; }
.chip {
  font-family: var(--mono); font-size: 11px; padding: 3px 9px; border-radius: 999px;
  border: 1px solid var(--line); color: var(--cyan); background: var(--cyan-dim);
  white-space: nowrap; max-width: 100%; overflow: hidden; text-overflow: ellipsis;
}
.chip.v { color: var(--violet); border-color: rgba(162, 144, 255, 0.35); background: rgba(162, 144, 255, 0.12); }
.chip.a { color: var(--amber); border-color: rgba(255, 190, 61, 0.4); background: var(--amber-dim); }
.chip.r { color: var(--red); border-color: rgba(255, 86, 104, 0.45); background: var(--red-dim); }
.chip.g { color: var(--lime); border-color: rgba(47, 230, 138, 0.4); background: var(--lime-dim); }
.chip.m { color: var(--magenta-hi); border-color: rgba(217, 43, 107, 0.45); background: var(--magenta-dim); }
.chip.x { color: var(--muted); background: rgba(255, 255, 255, 0.05); }
button.chip { cursor: pointer; }
button.chip.dev.off { color: var(--muted); background: transparent; }

/* Forms */
.fields { display: grid; gap: 2px; }
.field {
  display: grid; grid-template-columns: minmax(0, 1fr) minmax(180px, 52%); gap: 6px 16px;
  align-items: center; padding: 10px 0; border-top: 1px solid rgba(255, 255, 255, 0.07);
}
.field:first-child { border-top: 0; }
.field.stack { grid-template-columns: 1fr; }
.field.bool { grid-template-columns: minmax(0, 1fr) auto; }
@container (max-width: 480px) { .field:not(.bool) { grid-template-columns: minmax(0, 1fr); } }
.field label { font-weight: 600; font-size: 13px; color: var(--text); }
.field .help { grid-column: 1 / -1; color: var(--muted); font-size: 11.5px; line-height: 1.45; margin-top: -2px; }
.field .err { grid-column: 1 / -1; color: var(--red); font-family: var(--mono); font-size: 12px; }
.field.dirty label::after { content: " ●"; color: var(--magenta-hi); }

.form-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
@container (max-width: 520px) { .form-grid { grid-template-columns: 1fr; } }
.fg { display: flex; flex-direction: column; gap: 5px; }
.fg.full { grid-column: 1 / -1; }
.fg label { font-size: 12px; font-weight: 600; color: var(--muted); display: flex; justify-content: space-between; gap: 8px; }

input, select, textarea {
  width: 100%; font: inherit; font-size: 13px; color: var(--text);
  background: rgba(7, 11, 20, 0.65); border: 1px solid var(--line);
  border-radius: 9px; padding: 8px 11px; outline: none; transition: 0.15s;
}
textarea { font-family: var(--mono); font-size: 12px; min-height: 140px; resize: vertical; line-height: 1.5; }
input:focus, select:focus, textarea:focus { border-color: var(--cyan); box-shadow: 0 0 0 3px rgba(24, 216, 223, 0.14); }
input:disabled, select:disabled, textarea:disabled { opacity: 0.5; cursor: not-allowed; }
select option { background: #101627; color: var(--text); }
.mono { font-family: var(--mono); }
.row { display: flex; gap: 8px; align-items: center; }
.row > * { min-width: 0; }
.row.wrap { flex-wrap: wrap; }
input[type=range] { -webkit-appearance: none; appearance: none; height: 4px; padding: 0; border: 0; background: rgba(24, 216, 223, 0.35); border-radius: 4px; }
input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; width: 15px; height: 15px; border-radius: 50%; background: var(--cyan); cursor: pointer; }
input.num { width: 92px; flex: none; font-family: var(--mono); text-align: right; }
.unit { font-family: var(--mono); color: var(--muted); font-size: 11.5px; }

/* Toggle Switch */
.switch { justify-self: end; position: relative; width: 46px; height: 24px; flex: none; display: inline-block; }
.switch input { opacity: 0; width: 100%; height: 100%; margin: 0; position: absolute; cursor: pointer; z-index: 1; }
.switch i { position: absolute; inset: 0; border-radius: 99px; background: rgba(255, 255, 255, 0.14); border: 1px solid var(--line); transition: 0.2s; }
.switch i::after { content: ""; position: absolute; top: 2px; left: 2px; width: 18px; height: 18px; border-radius: 50%; background: #fff; transition: 0.2s; }
.switch input:checked + i { background: linear-gradient(135deg, var(--cyan), #0da8b8); border-color: rgba(24, 216, 223, 0.65); }
.switch.mag input:checked + i { background: linear-gradient(135deg, var(--magenta), #a61e52); border-color: rgba(217, 43, 107, 0.65); }
.switch input:checked + i::after { left: 24px; }

.trow {
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
  padding: 9px 12px; border-radius: 12px; background: rgba(7, 11, 20, 0.45); border: 1px solid var(--line);
}
.trow .tt { font-weight: 600; font-size: 13px; }
.trow .td { font-size: 11.5px; color: var(--muted); }

/* Buttons */
button.btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  font-family: var(--sans); font-size: 12.5px; font-weight: 600;
  color: #fff; padding: 8px 14px; border-radius: 9px; cursor: pointer;
  border: 1px solid rgba(24, 216, 223, 0.5);
  background: linear-gradient(135deg, rgba(24, 216, 223, 0.28), rgba(14, 152, 168, 0.36));
  transition: 0.16s; white-space: nowrap;
}
button.btn:hover:not(:disabled) { background: linear-gradient(135deg, rgba(24, 216, 223, 0.42), rgba(14, 152, 168, 0.52)); transform: translateY(-1px); }
button.btn:disabled { opacity: 0.45; cursor: not-allowed; }
button.btn.ghost { background: rgba(255, 255, 255, 0.06); border-color: var(--line); color: var(--text); }
button.btn.ghost:hover:not(:disabled) { background: rgba(255, 255, 255, 0.13); }
button.btn.mag { background: linear-gradient(135deg, rgba(217, 43, 107, 0.78), rgba(164, 24, 80, 0.84)); border-color: rgba(255, 118, 168, 0.5); }
button.btn.danger { background: var(--red-dim); border-color: rgba(255, 86, 104, 0.5); color: #ffc6ce; }
button.btn.sm { padding: 5px 10px; font-size: 11.5px; }
button.x { background: none; border: 0; color: var(--muted); cursor: pointer; padding: 4px 7px; border-radius: 6px; font-size: 16px; line-height: 1; }
button.x:hover { color: var(--red); background: var(--red-dim); }
button.x.edit:hover { color: var(--cyan); background: var(--cyan-dim); }

/* Lists & Items */
.list { display: grid; gap: 8px; grid-template-columns: minmax(0, 1fr); }
.scroll-list { max-height: 62vh; overflow-y: auto; padding-right: 4px; }
.item {
  display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px;
  border-radius: 12px; background: rgba(7, 11, 20, 0.48); border: 1px solid var(--line);
}
.item .grow { flex: 1; min-width: 0; word-break: break-word; }
.item .msg { white-space: pre-wrap; word-break: break-word; }
.item .t {
  display: flex; flex-wrap: wrap; align-items: center; gap: 6px;
  color: var(--muted); font-family: var(--mono); font-size: 11px; margin-bottom: 5px;
}
.owner { font-family: var(--mono); font-size: 11px; letter-spacing: 0.15em; text-transform: uppercase; color: var(--violet); margin: 12px 0 6px; }
.addfact { display: grid; grid-template-columns: minmax(0, 150px) minmax(0, 1fr) auto; gap: 8px; margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--line); }
@container (max-width: 470px) { .addfact { grid-template-columns: 1fr; } }

/* Voice People */
.people { display: grid; gap: 12px; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); }
.person { border-radius: 14px; padding: 14px; background: rgba(7, 11, 20, 0.5); border: 1px solid var(--line); display: grid; gap: 10px; }
.person .head { display: flex; align-items: center; gap: 12px; }
.avatar {
  width: 40px; height: 40px; border-radius: 11px; display: grid; place-items: center;
  font-weight: 800; font-size: 16px; color: #09101a;
  background: linear-gradient(135deg, var(--cyan), var(--magenta));
}
.avatar.off { background: rgba(255, 255, 255, 0.08); color: var(--muted); }

/* MCP Servers */
.server { border-radius: 14px; padding: 14px; background: rgba(7, 11, 20, 0.5); border: 1px solid var(--line); display: grid; gap: 10px; }
.server .top { display: flex; gap: 8px; align-items: center; }
.server .top .grow { flex: 1; min-width: 0; font-family: var(--mono); font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.envrow { display: grid; grid-template-columns: 1fr 1fr auto; gap: 8px; }
.combo { position: relative; }
.menu-list {
  position: absolute; z-index: 20; left: 0; right: 0; top: calc(100% + 5px); max-height: 280px; overflow: auto;
  background: #0d1324; border: 1px solid var(--line-hi); border-radius: 12px; padding: 6px;
  box-shadow: 0 16px 36px rgba(0, 0, 0, 0.65); display: grid; gap: 2px;
}
.menu-list button {
  text-align: left; background: none; border: 0; color: var(--text); padding: 7px 10px; border-radius: 8px;
  cursor: pointer; font-family: var(--mono); font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.menu-list button:hover { background: var(--cyan-dim); }
.menu-list button.on { color: var(--cyan); }
.menu-list button.rescan { color: var(--muted); border-top: 1px solid var(--line); margin-top: 4px; }

/* Logs & Notice */
.logbox {
  background: rgba(6, 9, 16, 0.72); border: 1px solid var(--line); border-radius: 12px;
  padding: 10px 12px; font-family: var(--mono); font-size: 12px; height: 55vh; overflow: auto;
  display: flex; flex-direction: column; gap: 4px;
}
.lline { display: flex; gap: 8px; word-break: break-word; }
.lline .ts { color: var(--dim); flex: none; }
.lline .tg { color: var(--cyan); font-weight: 700; flex: none; }
.lline.WARN .tg, .lline.WARN .mg { color: var(--amber); }
.lline.ERROR .tg, .lline.ERROR .mg { color: var(--red); }

.notice { padding: 11px 14px; border-radius: 12px; border: 1px solid var(--line); background: rgba(7, 11, 20, 0.5); font-size: 12.5px; }
.notice.amber { background: var(--amber-dim); border-color: rgba(255, 190, 61, 0.45); color: #ffe5ad; }
.notice.cyan { background: var(--cyan-dim); border-color: rgba(24, 216, 223, 0.45); color: #d5feff; }
.notice.red { background: var(--red-dim); border-color: rgba(255, 86, 104, 0.5); color: #ffd2d8; }

.triplet { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 12px; border-radius: 12px; background: rgba(7, 11, 20, 0.48); border: 1px solid var(--line); }
.tflow { display: flex; flex-wrap: wrap; align-items: center; gap: 7px; font-size: 13px; }
.tnode { padding: 3px 9px; border-radius: 6px; background: rgba(255, 255, 255, 0.09); font-weight: 600; }
.trel { padding: 3px 9px; border-radius: 99px; background: var(--cyan-dim); color: var(--cyan); font-family: var(--mono); font-size: 11.5px; font-weight: 600; }

/* === AGENT / CHAT WORKSPACE === */
.agent-shell {
  display: grid;
  grid-template-columns: 248px minmax(0, 1fr);
  height: calc(100dvh - 116px);
  min-height: 480px;
  border-radius: 18px;
  overflow: hidden;
  background: var(--glass);
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
  border: 1px solid var(--line);
  box-shadow: 0 18px 46px -26px rgba(0, 0, 0, 0.85);
}
.agent-side {
  display: flex;
  flex-direction: column;
  border-right: 1px solid var(--line);
  background: rgba(7, 11, 20, 0.36);
  min-height: 0;
}
.agent-side-head {
  padding: 12px;
  border-bottom: 1px solid var(--line);
}
.agent-chat-list {
  flex: 1;
  overflow-y: auto;
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.achat-row {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 8px 10px;
  border-radius: 10px;
  cursor: pointer;
  border: 1px solid transparent;
  transition: 0.14s;
}
.achat-row:hover {
  background: rgba(255, 255, 255, 0.06);
}
.achat-row.on {
  background: var(--cyan-dim);
  border-color: rgba(24, 216, 223, 0.38);
}
.achat-info {
  flex: 1;
  min-width: 0;
}
.achat-title {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.achat-sub {
  font-family: var(--mono);
  font-size: 10.5px;
  color: var(--muted);
  display: flex;
  align-items: center;
  gap: 6px;
}
.achat-act {
  opacity: 0;
  transition: 0.12s;
  flex: none;
  font-size: 14px;
  padding: 3px 5px;
}
.achat-row:hover .achat-act,
.achat-row.on .achat-act {
  opacity: 0.78;
}
.achat-act:hover { opacity: 1 !important; }

.agent-main {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  position: relative;
}
.agent-main.drag-over::after {
  content: "";
  position: absolute;
  inset: 8px;
  border-radius: 14px;
  border: 2px dashed var(--cyan);
  background: rgba(24, 216, 223, 0.12);
  pointer-events: none;
  z-index: 15;
}
.agent-top {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 16px;
  border-bottom: 1px solid var(--line);
  background: rgba(7, 11, 20, 0.28);
  flex-wrap: wrap;
}
.agent-side-toggle {
  display: none;
}
.agent-title-wrap {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 1;
  min-width: 100px;
}
.agent-title {
  font-weight: 600;
  font-size: 14px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mem-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: rgba(7, 11, 20, 0.45);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  user-select: none;
  transition: 0.15s;
}
.mem-pill.off {
  border-color: rgba(255, 190, 61, 0.45);
  background: var(--amber-dim);
  color: var(--amber);
}
.mem-pill .switch {
  width: 34px;
  height: 18px;
}
.mem-pill .switch i::after {
  width: 12px;
  height: 12px;
  top: 2px;
  left: 2px;
}
.mem-pill .switch input:checked + i::after {
  left: 18px;
}
.agent-gear-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  padding: 0;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: rgba(7, 11, 20, 0.45);
  color: var(--muted);
  cursor: pointer;
  transition: 0.15s;
}
.agent-gear-btn:hover {
  border-color: var(--line-hi);
  background: var(--cyan-dim);
  color: var(--cyan);
}

.agent-msgs {
  flex: 1;
  overflow-y: auto;
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.agent-empty {
  margin: auto;
  text-align: center;
  max-width: 460px;
  color: var(--muted);
  display: grid;
  gap: 8px;
}
.agent-empty h3 {
  margin: 0;
  font-size: 17px;
  color: var(--text);
}
.amsg {
  display: flex;
  flex-direction: column;
  max-width: 84%;
  gap: 5px;
}
.amsg.user {
  align-self: flex-end;
  align-items: flex-end;
}
.amsg.assistant {
  align-self: flex-start;
  align-items: flex-start;
}
.abubble {
  padding: 11px 14px;
  border-radius: 15px;
  border: 1px solid var(--line);
  line-height: 1.52;
  word-break: break-word;
  font-size: 13.8px;
}
.amsg.user .abubble {
  background: linear-gradient(135deg, rgba(24, 216, 223, 0.18), rgba(14, 152, 168, 0.22));
  border-color: rgba(24, 216, 223, 0.34);
  border-bottom-right-radius: 5px;
  white-space: pre-wrap;
}
.amsg.assistant .abubble {
  background: rgba(7, 11, 20, 0.56);
  border-bottom-left-radius: 5px;
}
.amsg-imgs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 6px;
}
.amsg-imgs img {
  max-width: 220px;
  max-height: 170px;
  border-radius: 10px;
  border: 1px solid var(--line);
  object-fit: cover;
  display: block;
}
.amsg-files {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 6px;
}
.file-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: 8px;
  background: rgba(7, 11, 20, 0.62);
  border: 1px solid var(--line-hi);
  font-family: var(--mono);
  font-size: 11.5px;
  color: var(--cyan);
}
.file-badge small {
  color: var(--muted);
  font-size: 10.5px;
}
.ameta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font-family: var(--mono);
  font-size: 10.5px;
  color: var(--muted);
  padding: 0 4px;
}
.acursor {
  display: inline-block;
  width: 7px;
  height: 14px;
  background: var(--cyan);
  vertical-align: -2px;
  margin-left: 3px;
  animation: blink 1s steps(2, start) infinite;
}
@keyframes blink { to { opacity: 0; } }

/* Code blocks inside Assistant replies */
.codeblk {
  margin: 8px 0;
  border-radius: 10px;
  border: 1px solid var(--line);
  background: rgba(4, 7, 14, 0.85);
  overflow: hidden;
}
.codehead {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 5px 10px;
  border-bottom: 1px solid var(--line);
  background: rgba(255, 255, 255, 0.04);
  font-family: var(--mono);
  font-size: 11px;
  color: var(--muted);
}
.codeblk pre {
  margin: 0;
  padding: 10px 12px;
  overflow-x: auto;
  font-family: var(--mono);
  font-size: 12px;
  line-height: 1.5;
  color: #dff6ff;
}
.abubble code.inline {
  font-family: var(--mono);
  font-size: 12.2px;
  padding: 1px 5px;
  border-radius: 5px;
  background: rgba(255, 255, 255, 0.09);
  color: #bdf6fa;
}
.abubble p { margin: 0 0 8px; }
.abubble p:last-child { margin-bottom: 0; }

/* Agent Composer */
.agent-comp {
  padding: 12px 16px 14px;
  border-top: 1px solid var(--line);
  background: rgba(7, 11, 20, 0.34);
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.attach-strip {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.img-thumb {
  position: relative;
  width: 64px;
  height: 64px;
  border-radius: 10px;
  overflow: hidden;
  border: 1px solid var(--line-hi);
}
.img-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.img-thumb button {
  position: absolute;
  top: 2px;
  right: 2px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: 0;
  background: rgba(8, 12, 22, 0.85);
  color: #fff;
  cursor: pointer;
  font-size: 13px;
  line-height: 1;
  display: grid;
  place-items: center;
}
.file-chip {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 6px 10px;
  border-radius: 10px;
  background: rgba(7, 11, 20, 0.72);
  border: 1px solid var(--line-hi);
  font-family: var(--mono);
  font-size: 11.5px;
  color: var(--text);
}
.file-chip span.fname {
  max-width: 180px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--cyan);
}
.file-chip small {
  color: var(--muted);
  font-size: 10.5px;
}
.file-chip button {
  background: none;
  border: 0;
  color: var(--muted);
  cursor: pointer;
  font-size: 14px;
  line-height: 1;
  padding: 0 2px;
}
.file-chip button:hover {
  color: var(--red);
}
.agent-comp textarea {
  font-family: var(--sans);
  font-size: 13.8px;
  min-height: 56px;
  max-height: 210px;
  resize: none;
  padding: 10px 12px;
  border-radius: 12px;
  line-height: 1.48;
}
.agent-bar {
  display: flex;
  align-items: center;
  gap: 8px;
}
.agent-hint {
  font-size: 11px;
  color: var(--dim);
  margin-left: 4px;
}

@media (max-width: 820px) {
  .agent-shell {
    grid-template-columns: minmax(0, 1fr);
    position: relative;
  }
  .agent-side {
    display: none;
    position: absolute;
    inset: 0 auto 0 0;
    width: 260px;
    z-index: 20;
    background: rgba(11, 16, 28, 0.96);
    box-shadow: 12px 0 36px rgba(0, 0, 0, 0.6);
  }
  .agent-shell.side-open .agent-side {
    display: flex;
  }
  .agent-side-toggle {
    display: inline-flex;
  }
  .amsg { max-width: 94%; }
  .agent-hint { display: none; }
}

/* Save Bar, Toast, Confirm Modal */
.savebar {
  position: fixed; left: 50%; bottom: 20px; transform: translateX(-50%); z-index: 30;
  display: flex; align-items: center; gap: 12px; padding: 10px 14px 10px 18px; border-radius: 16px;
  background: rgba(12, 17, 30, 0.94); border: 1px solid var(--line-hi);
  box-shadow: 0 18px 46px rgba(0, 0, 0, 0.6); backdrop-filter: blur(16px);
  font-size: 12.5px; max-width: calc(100vw - 24px);
}
.savebar span { color: var(--magenta-hi); font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; }
.toast {
  position: fixed; right: 18px; top: 18px; z-index: 50; padding: 11px 16px; border-radius: 12px;
  background: rgba(12, 17, 30, 0.96); border: 1px solid var(--line-hi); font-size: 12.5px;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.55); max-width: 390px;
}
.toast.bad { border-color: rgba(255, 86, 104, 0.65); color: #ffd4da; }
.overlay {
  position: fixed; inset: 0; z-index: 60; background: rgba(6, 10, 18, 0.76);
  backdrop-filter: blur(12px); display: grid; place-items: center; padding: 20px;
}
.modal {
  width: 100%; max-width: 430px; background: rgba(14, 20, 34, 0.95);
  border: 1px solid rgba(255, 255, 255, 0.18); border-radius: 18px; padding: 22px;
  display: grid; gap: 14px; box-shadow: 0 24px 60px rgba(0, 0, 0, 0.6);
}
.modal h3 { margin: 0; font-size: 17px; }
.small { font-size: 12px; color: var(--muted); }
.empty { color: var(--muted); font-family: var(--mono); font-size: 12px; padding: 18px 0; text-align: center; }
.loading { display: grid; place-items: center; min-height: 220px; font-family: var(--mono); letter-spacing: 0.22em; color: var(--cyan); text-transform: uppercase; font-size: 12px; }
pre.manifest {
  background: rgba(6, 9, 16, 0.72); border: 1px solid var(--line); border-radius: 12px;
  padding: 12px; font-family: var(--mono); font-size: 11.5px; max-height: 280px; overflow: auto; color: #bdf6fa; margin: 0;
}

@media (max-width: 600px) {
  .page-wrap { padding: 10px 10px 110px; }
  :host([agent-mode]) .page-wrap { padding: 8px 8px 10px; }
  .brand small { display: none; }
  nav button { padding: 8px 10px; font-size: 11.5px; }
}

/* === Home Assistant Native Theme Mode === */
:host([theme="home_assistant"]) {
  --glass: var(--ha-card-background, var(--card-background-color, #1c1c1c));
  --glass-hi: var(--ha-card-background, var(--card-background-color, #1c1c1c));
  --glass-dark: var(--secondary-background-color, #111111);
  --line: var(--ha-card-border-color, var(--divider-color, rgba(127, 127, 127, 0.22)));
  --line-hi: var(--primary-color, #03a9f4);

  --cyan: var(--primary-color, #03a9f4);
  --cyan-dim: color-mix(in srgb, var(--primary-color, #03a9f4) 15%, transparent);
  --magenta: var(--accent-color, var(--primary-color, #ff9800));
  --magenta-hi: var(--accent-color, var(--primary-color, #ff9800));
  --magenta-dim: color-mix(in srgb, var(--accent-color, var(--primary-color, #ff9800)) 16%, transparent);
  --violet: var(--primary-color, #03a9f4);
  --lime: var(--success-color, #4caf50);
  --lime-dim: color-mix(in srgb, var(--success-color, #4caf50) 16%, transparent);
  --amber: var(--warning-color, #ffa600);
  --amber-dim: color-mix(in srgb, var(--warning-color, #ffa600) 16%, transparent);
  --red: var(--error-color, #db4437);
  --red-dim: color-mix(in srgb, var(--error-color, #db4437) 16%, transparent);

  --text: var(--primary-text-color, #e1e1e1);
  --muted: var(--secondary-text-color, #9b9b9b);
  --dim: var(--disabled-text-color, var(--secondary-text-color, #727272));

  background: var(--primary-background-color, #111111);
  background-attachment: scroll;
}
:host([theme="home_assistant"]) header,
:host([theme="home_assistant"]) nav,
:host([theme="home_assistant"]) .card,
:host([theme="home_assistant"]) .tile,
:host([theme="home_assistant"]) .agent-shell {
  background: var(--ha-card-background, var(--card-background-color, #1c1c1c));
  border: 1px solid var(--ha-card-border-color, var(--divider-color, rgba(127, 127, 127, 0.22)));
  border-radius: var(--ha-card-border-radius, 12px);
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
  box-shadow: var(--ha-card-box-shadow, none);
}
:host([theme="home_assistant"]) .card::before {
  display: none;
}
:host([theme="home_assistant"]) .brand-mark {
  background: var(--primary-color, #03a9f4);
  color: var(--text-primary-color, #ffffff);
  box-shadow: none;
}
:host([theme="home_assistant"]) nav button.on,
:host([theme="home_assistant"]) button.pill.agent-btn.on {
  background: var(--primary-color, #03a9f4);
  color: var(--text-primary-color, #ffffff);
  border-color: transparent;
  box-shadow: none;
}
:host([theme="home_assistant"]) nav button:hover:not(.on),
:host([theme="home_assistant"]) .pill,
:host([theme="home_assistant"]) .subtab,
:host([theme="home_assistant"]) button.btn.ghost {
  background: var(--secondary-background-color, rgba(127, 127, 127, 0.12));
  color: var(--primary-text-color);
}
:host([theme="home_assistant"]) button.pill.theme-btn:hover,
:host([theme="home_assistant"]) button.pill.agent-btn:hover:not(.on),
:host([theme="home_assistant"]) .agent-gear-btn:hover {
  border-color: var(--primary-color, #03a9f4);
  background: var(--cyan-dim);
  color: var(--primary-color, #03a9f4);
}
:host([theme="home_assistant"]) .subtab.on {
  background: var(--cyan-dim);
  border-color: var(--primary-color, #03a9f4);
  color: var(--primary-color, #03a9f4);
}
:host([theme="home_assistant"]) .spark,
:host([theme="home_assistant"]) .act-tile,
:host([theme="home_assistant"]) .turn,
:host([theme="home_assistant"]) .trow,
:host([theme="home_assistant"]) .item,
:host([theme="home_assistant"]) .person,
:host([theme="home_assistant"]) .server,
:host([theme="home_assistant"]) .triplet,
:host([theme="home_assistant"]) .notice,
:host([theme="home_assistant"]) .tnode,
:host([theme="home_assistant"]) .logbox,
:host([theme="home_assistant"]) pre.manifest,
:host([theme="home_assistant"]) .agent-side,
:host([theme="home_assistant"]) .agent-top,
:host([theme="home_assistant"]) .agent-comp,
:host([theme="home_assistant"]) .mem-pill,
:host([theme="home_assistant"]) .agent-gear-btn,
:host([theme="home_assistant"]) .file-badge,
:host([theme="home_assistant"]) .file-chip,
:host([theme="home_assistant"]) .amsg.assistant .abubble {
  background: var(--secondary-background-color, rgba(127, 127, 127, 0.08));
  color: var(--primary-text-color);
}
:host([theme="home_assistant"]) .amsg.user .abubble {
  background: var(--cyan-dim);
  border-color: var(--primary-color, #03a9f4);
  color: var(--primary-text-color);
}
:host([theme="home_assistant"]) .codeblk {
  background: var(--primary-background-color, #111111);
}
:host([theme="home_assistant"]) .codeblk pre,
:host([theme="home_assistant"]) .abubble code.inline {
  color: var(--primary-text-color);
}
:host([theme="home_assistant"]) .turn .q {
  color: var(--primary-text-color);
}
:host([theme="home_assistant"]) input,
:host([theme="home_assistant"]) select,
:host([theme="home_assistant"]) textarea {
  background: var(--secondary-background-color, rgba(127, 127, 127, 0.08));
  color: var(--primary-text-color);
  border-color: var(--divider-color, rgba(127, 127, 127, 0.25));
}
:host([theme="home_assistant"]) select option,
:host([theme="home_assistant"]) .menu-list,
:host([theme="home_assistant"]) .savebar,
:host([theme="home_assistant"]) .toast,
:host([theme="home_assistant"]) .modal {
  background: var(--ha-card-background, var(--card-background-color, #1c1c1c));
  color: var(--primary-text-color);
}
:host([theme="home_assistant"]) .field {
  border-top-color: var(--divider-color, rgba(127, 127, 127, 0.18));
}
:host([theme="home_assistant"]) .bar .track,
:host([theme="home_assistant"]) .switch i {
  background: var(--divider-color, rgba(127, 127, 127, 0.25));
}
:host([theme="home_assistant"]) .switch input:checked + i {
  background: var(--primary-color, #03a9f4);
  border-color: var(--primary-color, #03a9f4);
}
:host([theme="home_assistant"]) button.btn:not(.ghost):not(.danger) {
  background: var(--primary-color, #03a9f4);
  border-color: var(--primary-color, #03a9f4);
  color: var(--text-primary-color, #ffffff);
}
:host([theme="home_assistant"]) button.btn.danger {
  color: var(--error-color, #db4437);
}
`;

class AIStudioPanel extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._tab = this._savedTab();
    this._theme = this._savedTheme();
    this._agentMode = false;
    this._coreSub = "config"; // config | prompt | security | logs
    this._memSub = "core_buffer"; // core_buffer | core_diary | core_graph | plugin

    this._entryId = null;
    this._entries = [];
    this._status = null;
    this._settings = null;
    this._edits = {};
    this._errors = {};

    this._voice = null;
    this._memory = null;
    this._mcp = null;
    this._mcpEdit = null;
    this._models = null;

    // AI Core state
    this._coreStatus = null;
    this._coreConfig = null;
    this._coreRestartFields = [];
    this._coreSecrets = null;
    this._coreLogs = [];
    this._coreModels = [];
    this._coreManifest = null;
    this._coreTestResult = null;
    this._rotatedKey = null;

    // AI Core Memory state
    this._coreMemSearch = "";
    this._coreBufFilter = "all";
    this._coreMemData = null;
    this._coreMemError = null;
    this._coreMemReqId = 0;
    this._logFilter = "";
    this._logLevel = "ALL";

    // Agent / Chat state
    this._agentChats = [];
    this._agentChat = null; // full active chat {id, title, memory, entry_id, messages: []}
    this._agentMemory = true;
    this._agentDraft = "";
    this._agentPendingImgs = []; // [{data, mime_type, thumb}]
    this._agentPendingFiles = []; // [{name, content, size, ext}]
    this._agentStreaming = false;
    this._agentStreamText = "";
    this._agentUnsub = null;
    this._agentSideOpen = false;
    this._agentLoaded = false;
    this._agentSettings = null;
    this._codeBlocks = [];
    this._renameChatId = null;

    this._busy = false;
    this._started = false;
    this._confirmResolve = null;
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._started) {
      this._started = true;
      this._boot();
    }
  }
  get hass() {
    return this._hass;
  }
  set narrow(v) {
    this.toggleAttribute("narrow", !!v);
  }
  set panel(_v) {}
  set route(_v) {}

  connectedCallback() {
    this._timer = setInterval(() => this._tick(), 5000);
    this._vis = () => document.visibilityState === "visible" && this._tick();
    document.addEventListener("visibilitychange", this._vis);
  }

  disconnectedCallback() {
    clearInterval(this._timer);
    document.removeEventListener("visibilitychange", this._vis);
    this._stopAgentStream();
  }

  _isDe() {
    const lang = String(this._hass?.language || navigator.language || "en").toLowerCase();
    return lang.startsWith("de");
  }

  _t(de, en) {
    return this._isDe() ? de : en;
  }

  _savedTheme() {
    try {
      const t = localStorage.getItem("ai_studio_panel_theme");
      if (t === "ai_studio" || t === "home_assistant") return t;
    } catch (_e) {
      /* ignore */
    }
    return "ai_studio";
  }

  _hasLocalTheme() {
    try {
      const t = localStorage.getItem("ai_studio_panel_theme");
      return t === "ai_studio" || t === "home_assistant";
    } catch (_e) {
      return false;
    }
  }

  _applyTheme(theme, persist = true) {
    const resolved = theme === "home_assistant" ? "home_assistant" : "ai_studio";
    this._theme = resolved;
    this.setAttribute("theme", resolved);
    if (persist) {
      try {
        localStorage.setItem("ai_studio_panel_theme", resolved);
      } catch (_e) {
        /* ignore */
      }
    }
    this._renderThemeButton();
  }

  _renderThemeButton() {
    const btn = this.shadowRoot?.getElementById("htheme");
    if (!btn) return;
    if (this._theme === "home_assistant") {
      btn.innerHTML = `${icon("M3 10.5L12 3l9 7.5V21h-6v-6H9v6H3z", 13)}${this._t("HA-Design", "HA Theme")}`;
      btn.title = this._t("Auf AI Studio Glas-Design umschalten", "Switch to AI Studio glass theme");
    } else {
      btn.innerHTML = `${icon("M12 2l2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8z", 13)}AI Studio`;
      btn.title = this._t("Auf Home Assistant Design umschalten", "Switch to Home Assistant theme");
    }
  }

  _renderAgentButton() {
    const btn = this.shadowRoot?.getElementById("hagent");
    if (!btn) return;
    btn.classList.toggle("on", this._agentMode);
    btn.innerHTML = `${icon("M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z", 13)}Agent`;
    btn.title = this._agentMode
      ? this._t("Zurück zum AI Studio", "Back to AI Studio")
      : this._t("Agent-Chat öffnen", "Open Agent chat");
  }

  _savedTab() {
    try {
      const t = localStorage.getItem("ai_studio_panel_tab");
      if (TABS.some((x) => x.id === t)) return t;
    } catch (_e) {
      /* ignore */
    }
    return "studio";
  }

  _ws(type, data = {}) {
    const msg = { type, ...data };
    const noEntry = new Set([
      "ai_plugin/entries",
      "ai_plugin/mcp/preset",
      "ai_plugin/memory/forget",
      "ai_plugin/memory/edit",
      "ai_plugin/agent/settings/get",
      "ai_plugin/agent/settings/save",
      "ai_plugin/agent/list",
      "ai_plugin/agent/get",
      "ai_plugin/agent/create",
      "ai_plugin/agent/update",
      "ai_plugin/agent/delete",
    ]);
    if (this._entryId && !("entry_id" in msg) && !noEntry.has(type)) {
      msg.entry_id = this._entryId;
    }
    return this._hass.callWS(msg);
  }

  _confirm(title, text, okLabel, danger = false) {
    const confirmLabel = okLabel || this._t("Bestätigen", "Confirm");
    return new Promise((resolve) => {
      this._confirmResolve = resolve;
      const box = this.shadowRoot.getElementById("modal-slot");
      box.innerHTML = `
        <div class="overlay">
          <div class="modal">
            <h3>${esc(title)}</h3>
            <div class="small" style="font-size:13.5px; color:var(--text);">${esc(text)}</div>
            <div class="row" style="justify-content:flex-end;">
              <button class="btn ghost sm" data-act="confirm-no">${this._t("Abbrechen", "Cancel")}</button>
              <button class="btn ${danger ? "danger" : "mag"} sm" data-act="confirm-yes">${esc(confirmLabel)}</button>
            </div>
          </div>
        </div>`;
    });
  }

  _closeConfirm(answer) {
    const box = this.shadowRoot.getElementById("modal-slot");
    if (box) box.innerHTML = "";
    if (this._confirmResolve) {
      const fn = this._confirmResolve;
      this._confirmResolve = null;
      fn(answer);
    }
  }

  _openRenameModal(chatId) {
    const summary = this._agentChats.find((c) => c.id === chatId);
    const currentTitle =
      (this._agentChat?.id === chatId ? this._agentChat.title : summary?.title) || "";
    this._renameChatId = chatId;
    const box = this.shadowRoot.getElementById("modal-slot");
    box.innerHTML = `
      <div class="overlay">
        <div class="modal">
          <h3>${this._t("Chat umbenennen", "Rename chat")}</h3>
          <input id="rename-input" type="text" maxlength="80" value="${esc(currentTitle)}" placeholder="${this._t("Neuer Chat-Titel…", "New chat title…")}">
          <div class="row" style="justify-content:flex-end;">
            <button type="button" class="btn ghost sm" data-act="rename-cancel">${this._t("Abbrechen", "Cancel")}</button>
            <button type="button" class="btn sm" data-act="rename-save">${this._t("Speichern", "Save")}</button>
          </div>
        </div>
      </div>`;
    requestAnimationFrame(() => {
      const inp = this.shadowRoot.getElementById("rename-input");
      if (inp) {
        inp.focus();
        inp.select();
      }
    });
  }

  _closeRenameModal() {
    this._renameChatId = null;
    const box = this.shadowRoot.getElementById("modal-slot");
    if (box) box.innerHTML = "";
  }

  async _submitRenameModal() {
    const chatId = this._renameChatId;
    const inp = this.shadowRoot.getElementById("rename-input");
    const newTitle = (inp?.value || "").trim();
    if (!chatId || !newTitle) {
      this._closeRenameModal();
      return;
    }
    this._closeRenameModal();
    try {
      const r = await this._ws("ai_plugin/agent/update", {
        chat_id: chatId,
        title: newTitle,
      });
      if (r?.chat) {
        this._upsertAgentSummary(r.chat);
        if (this._agentChat?.id === chatId) {
          this._agentChat.title = r.chat.title;
        }
        this._updateAgentHeaderTitle();
        this._renderAgentSidebarOnly();
        this._toast(this._t("Chat umbenannt.", "Chat renamed."));
      }
    } catch (err) {
      this._toast(err.message || String(err), true);
    }
  }

  async _openAgentSettingsModal() {
    const box = this.shadowRoot.getElementById("modal-slot");
    const cached = this._agentSettings || {
      max_chats: 500,
      max_messages: 1000,
      chat_count: this._agentChats.length,
    };
    const renderBody = (s) => `
      <div class="overlay">
        <div class="modal">
          <h3>${this._t("Chat-Speicher & Limits", "Chat Storage & Limits")}</h3>
          <div class="form-grid">
            <div class="fg">
              <label>${this._t("Maximale Chats", "Maximum chats")}</label>
              <input id="ag-set-max-chats" type="number" min="10" max="50000" step="10" value="${esc(s.max_chats)}">
            </div>
            <div class="fg">
              <label>${this._t("Max. Nachrichten / Chat", "Max messages / chat")}</label>
              <input id="ag-set-max-messages" type="number" min="20" max="50000" step="20" value="${esc(s.max_messages)}">
            </div>
          </div>
          <div class="small">
            ${this._t(
              `Aktuell in SQLite gespeichert: ${s.chat_count} Chat(s).`,
              `Currently stored in SQLite: ${s.chat_count} chat(s).`
            )}
          </div>
          <div class="notice cyan" style="font-size:12px;">
            ${this._t(
              "Begrenzt nur die lokale SQLite-Historie in Home Assistant – nicht das aktive Kurzzeit-Gedächtnis (recent_history_limit) von AI Core.",
              "Limits only the local SQLite history in Home Assistant — not AI Core's active short-term context (recent_history_limit)."
            )}
          </div>
          <div class="row" style="justify-content:flex-end;">
            <button type="button" class="btn ghost sm" data-act="ag-settings-cancel">${this._t("Abbrechen", "Cancel")}</button>
            <button type="button" class="btn sm" data-act="ag-settings-save">${this._t("Speichern", "Save")}</button>
          </div>
        </div>
      </div>`;

    box.innerHTML = renderBody(cached);
    try {
      const fresh = await this._ws("ai_plugin/agent/settings/get");
      if (fresh && box.innerHTML) {
        this._agentSettings = fresh;
        box.innerHTML = renderBody(fresh);
      }
    } catch (err) {
      this._toast(err.message || String(err), true);
    }
  }

  _closeAgentSettingsModal() {
    const box = this.shadowRoot.getElementById("modal-slot");
    if (box) box.innerHTML = "";
  }

  async _submitAgentSettingsModal() {
    const chatsInp = this.shadowRoot.getElementById("ag-set-max-chats");
    const msgsInp = this.shadowRoot.getElementById("ag-set-max-messages");
    const maxChats = Math.max(10, Math.min(50000, parseInt(chatsInp?.value, 10) || 500));
    const maxMessages = Math.max(20, Math.min(50000, parseInt(msgsInp?.value, 10) || 1000));
    const currentCount = this._agentSettings?.chat_count ?? this._agentChats.length;

    this._closeAgentSettingsModal();

    if (maxChats < currentCount) {
      const diff = currentCount - maxChats;
      const ok = await this._confirm(
        this._t("Ältere Chats entfernen?", "Prune older chats?"),
        this._t(
          `Du hast aktuell ${currentCount} Chats gespeichert. Mit dem neuen Limit von ${maxChats} werden die ${diff} ältesten Chats dauerhaft gelöscht.`,
          `You currently have ${currentCount} chats stored. Lowering the limit to ${maxChats} will permanently delete the ${diff} oldest chat(s).`
        ),
        this._t("Kürzen & Speichern", "Prune & Save"),
        true
      );
      if (!ok) return;
    }

    try {
      const saved = await this._ws("ai_plugin/agent/settings/save", {
        max_chats: maxChats,
        max_messages: maxMessages,
      });
      this._agentSettings = saved;
      this._toast(
        this._t(
          `Limits gespeichert (${saved.max_chats} Chats · ${saved.max_messages} Nachrichten).`,
          `Limits saved (${saved.max_chats} chats · ${saved.max_messages} messages).`
        )
      );
      await this._loadAgentList(false);
    } catch (err) {
      this._toast(err.message || String(err), true);
    }
  }

  async _boot() {
    this._applyTheme(this._savedTheme(), false);
    this._renderShell();
    this._renderThemeButton();
    this._renderAgentButton();
    try {
      this._entries = await this._ws("ai_plugin/entries");
      const loaded = this._entries.find((e) => e.loaded);
      this._entryId = (loaded || this._entries[0] || {}).entry_id || null;
    } catch (e) {
      this._fatal(e);
      return;
    }
    if (!this._entryId || !this._entries.some((e) => e.loaded)) {
      this._fatal({
        message: this._t(
          "Keine geladene AI-Plugin-Instanz gefunden. Prüfe Einstellungen → Geräte & Dienste.",
          "No loaded AI Plugin entry found. Check Settings → Devices & services."
        ),
      });
      return;
    }
    await this._loadAll();
  }

  async _loadAll() {
    await Promise.all([this._loadStatus(), this._loadSettings(), this._loadCoreStatus()]);
    if (!this._coreEnabled() && this._memSub.startsWith("core_")) {
      this._memSub = "plugin";
    }
    this._render();
    if (!this._agentMode) {
      this._loadTabData();
    }
  }

  _coreEnabled() {
    if (this._coreStatus && typeof this._coreStatus.enabled === "boolean") {
      return this._coreStatus.enabled;
    }
    return Boolean(this._status?.ai_core?.enabled);
  }

  async _loadStatus() {
    try {
      this._status = await this._ws("ai_plugin/status");
    } catch (e) {
      this._status = { error: e.message || String(e) };
    }
  }

  async _loadSettings() {
    try {
      const res = await this._ws("ai_plugin/settings", { language: this._hass.language });
      const sections = {};
      for (const s of res.sections) sections[s.id] = s;
      this._settings = sections;
      const theme = sections.system_fallback?.values?.panel_theme;
      if (theme && !this._hasLocalTheme()) {
        this._applyTheme(theme, false);
      }
    } catch (e) {
      this._toast(`${this._t("Einstellungen", "Settings")}: ${e.message || e}`, true);
    }
  }

  async _loadCoreStatus() {
    try {
      this._coreStatus = await this._ws("ai_plugin/core/status");
    } catch (e) {
      this._coreStatus = { enabled: this._coreEnabled(), online: false, error: e.message || String(e) };
    }
  }

  async _loadCoreDetails() {
    await this._loadCoreStatus();
    if (!this._coreStatus?.online) {
      this._renderMain();
      return;
    }
    const jobs = [];
    if (this._coreSub === "config" || this._coreSub === "prompt" || this._coreSub === "security") {
      jobs.push(
        this._ws("ai_plugin/core/config")
          .then((r) => {
            this._coreConfig = r.config;
          })
          .catch(() => {})
      );
    }
    if (this._coreSub === "config") {
      jobs.push(
        this._ws("ai_plugin/core/ollama/models")
          .then((r) => {
            this._coreModels = r.installed || [];
          })
          .catch(() => {})
      );
    }
    if (this._coreSub === "security") {
      jobs.push(
        this._ws("ai_plugin/core/secrets")
          .then((r) => {
            this._coreSecrets = r.secrets || {};
          })
          .catch(() => {})
      );
    }
    if (this._coreSub === "logs") {
      jobs.push(
        this._ws("ai_plugin/core/logs", { limit: 180 })
          .then((r) => {
            this._coreLogs = r.entries || [];
          })
          .catch(() => {})
      );
    }
    await Promise.all(jobs);
    this._renderMain();
  }

  async _loadCoreMemory(rerenderListOnly = false) {
    const reqId = ++this._coreMemReqId;
    const sub = this._memSub;
    this._coreMemError = null;

    if (!this._coreEnabled() || !this._coreStatus?.online) {
      this._coreMemData = { total: 0, items: [] };
      if (rerenderListOnly) this._renderCoreMemListOnly();
      else this._renderMain();
      return;
    }

    try {
      let data = { total: 0, items: [] };
      if (sub === "core_buffer") {
        data = await this._ws("ai_plugin/core/memory/buffer", {
          q: this._coreMemSearch,
          archived: this._coreBufFilter,
          limit: 120,
        });
      } else if (sub === "core_diary") {
        data = await this._ws("ai_plugin/core/memory/diary", {
          q: this._coreMemSearch,
          limit: 80,
        });
      } else if (sub === "core_graph") {
        data = await this._ws("ai_plugin/core/memory/graph", {
          q: this._coreMemSearch,
          limit: 200,
        });
      }
      if (reqId !== this._coreMemReqId || this._memSub !== sub) return;
      this._coreMemData = data;
    } catch (e) {
      if (reqId !== this._coreMemReqId || this._memSub !== sub) return;
      this._coreMemData = { total: 0, items: [] };
      this._coreMemError = e.message || String(e);
      this._toast(`AI Core Memory: ${this._coreMemError}`, true);
    }

    if (rerenderListOnly) this._renderCoreMemListOnly();
    else this._renderMain();
  }

  async _loadTabData() {
    if (this._agentMode) return;
    const t = this._tab;
    try {
      if (t === "aicore") {
        await this._loadCoreDetails();
        return;
      }
      if (t === "voice") this._voice = await this._ws("ai_plugin/voice");
      if (t === "memory") {
        await this._loadCoreStatus();
        if (this._memSub === "plugin") {
          this._memory = await this._ws("ai_plugin/memory");
        } else {
          await this._loadCoreMemory(false);
          return;
        }
      }
      if (t === "tools" && !this._mcpEdit) {
        this._mcp = await this._ws("ai_plugin/mcp");
        this._mcpEdit = JSON.parse(JSON.stringify(this._mcp.servers));
      }
    } catch (e) {
      this._toast(e.message || String(e), true);
    }
    this._renderMain();
  }

  async _tick() {
    if (document.visibilityState !== "visible" || !this._entryId || this._busy || this._agentMode) return;
    if (this._tab === "studio") {
      await Promise.all([this._loadStatus(), this._loadCoreStatus()]);
      this._renderMain();
      this._renderHeaderStatus();
    } else if (this._tab === "aicore" && this._coreSub === "logs" && this._coreEnabled()) {
      try {
        const r = await this._ws("ai_plugin/core/logs", { limit: 180 });
        this._coreLogs = r.entries || [];
        this._renderCoreLogsOnly();
      } catch (_e) {
        /* ignore transient poll error */
      }
    }
  }

  // ── Agent / Chat Helpers ───────────────────────────────────────────────

  async _openAgentMode() {
    this._agentMode = true;
    this.setAttribute("agent-mode", "");
    this._renderAgentButton();
    this._renderMain();
    if (!this._agentLoaded) {
      await this._loadAgentList(true);
    } else {
      this._scrollAgentBottom();
    }
  }

  _closeAgentMode() {
    this._agentMode = false;
    this.removeAttribute("agent-mode");
    this._renderAgentButton();
    this._render();
    this._loadTabData();
  }

  async _loadAgentList(openFirst = false) {
    try {
      const r = await this._ws("ai_plugin/agent/list");
      this._agentChats = r.chats || [];
      this._agentLoaded = true;
      if (this._agentChat && !this._agentChats.some((c) => c.id === this._agentChat.id)) {
        this._agentChat = null;
      }
      if (openFirst && !this._agentChat && this._agentChats.length) {
        await this._selectAgentChat(this._agentChats[0].id);
        return;
      }
    } catch (e) {
      this._toast(`Agent: ${e.message || e}`, true);
    }
    if (this._agentMode) this._renderMain();
  }

  async _selectAgentChat(chatId) {
    this._stopAgentStream();
    try {
      const r = await this._ws("ai_plugin/agent/get", { chat_id: chatId });
      this._agentChat = r.chat;
      this._agentMemory = Boolean(r.chat?.memory ?? true);
      this._agentSideOpen = false;
      if (r.chat?.entry_id && this._entries.some((e) => e.entry_id === r.chat.entry_id && e.loaded)) {
        if (this._entryId !== r.chat.entry_id) {
          this._entryId = r.chat.entry_id;
          this._renderNav();
          this._loadStatus().then(() => this._renderHeaderStatus());
        }
      }
    } catch (e) {
      this._toast(`Agent: ${e.message || e}`, true);
    }
    if (this._agentMode) {
      this._renderMain();
      this._scrollAgentBottom();
    }
  }

  async _newAgentChat() {
    this._stopAgentStream();
    this._agentChat = null;
    this._agentPendingImgs = [];
    this._agentPendingFiles = [];
    this._agentSideOpen = false;
    this._renderMain();
    this.shadowRoot.getElementById("ag-input")?.focus();
  }

  async _deleteAgentChat(chatId) {
    const target = this._agentChats.find((c) => c.id === chatId);
    const ok = await this._confirm(
      this._t("Chat löschen?", "Delete chat?"),
      this._t(`"${target?.title || "Chat"}" dauerhaft aus Home Assistant entfernen?`, `Permanently delete "${target?.title || "Chat"}" from Home Assistant?`),
      this._t("Löschen", "Delete"),
      true
    );
    if (!ok) return;
    try {
      await this._ws("ai_plugin/agent/delete", { chat_id: chatId });
      this._agentChats = this._agentChats.filter((c) => c.id !== chatId);
      if (this._agentChat?.id === chatId) {
        this._agentChat = null;
        if (this._agentChats.length) {
          await this._selectAgentChat(this._agentChats[0].id);
          return;
        }
      }
      this._renderMain();
    } catch (e) {
      this._toast(e.message || String(e), true);
    }
  }

  _stopAgentStream() {
    if (this._agentUnsub) {
      try {
        this._agentUnsub();
      } catch (_e) {
        /* ignore */
      }
      this._agentUnsub = null;
    }
    this._agentStreaming = false;
    this._agentStreamText = "";
  }

  async _sendAgentMessage() {
    if (this._agentStreaming) return;
    const inp = this.shadowRoot.getElementById("ag-input");
    const text = (inp ? inp.value : this._agentDraft).trim();
    const images = [...this._agentPendingImgs];
    const files = [...this._agentPendingFiles];
    if (!text && !images.length && !files.length) return;

    // Ensure persistent chat exists in HA SQLite storage
    if (!this._agentChat) {
      try {
        const created = await this._ws("ai_plugin/agent/create", {
          entry_id: this._entryId,
          memory: this._agentMemory,
        });
        this._agentChat = created.chat;
        this._upsertAgentSummary({
          id: created.chat.id,
          title: created.chat.title,
          entry_id: created.chat.entry_id,
          memory: created.chat.memory,
          updated_at: created.chat.updated_at,
          count: 0,
        });
      } catch (e) {
        this._toast(`Agent: ${e.message || e}`, true);
        return;
      }
    }

    // Clear composer immediately
    this._agentDraft = "";
    this._agentPendingImgs = [];
    this._agentPendingFiles = [];
    if (inp) {
      inp.value = "";
      inp.style.height = "auto";
    }

    // Optimistically show user message
    const userMsg = {
      role: "user",
      text,
      time: new Date().toISOString(),
      ephemeral: !this._agentMemory,
      images: images.map((i) => i.thumb).filter(Boolean),
      files: files.map((f) => ({ name: f.name, size: f.size, ext: f.ext })),
    };
    this._agentChat.messages = [...(this._agentChat.messages || []), userMsg];
    this._agentStreaming = true;
    this._agentStreamText = "";
    this._renderMain();
    this._scrollAgentBottom();

    const payload = {
      type: "ai_plugin/agent/send",
      chat_id: this._agentChat.id,
      entry_id: this._entryId,
      text,
      memory: this._agentMemory,
      language: this._hass.language,
      images,
      files: files.map((f) => ({ name: f.name, content: f.content, size: f.size })),
    };

    try {
      const unsub = await this._hass.connection.subscribeMessage((ev) => {
        if (!ev) return;
        if (ev.event === "chat_updated" && ev.chat) {
          this._upsertAgentSummary(ev.chat);
          if (this._agentChat && this._agentChat.id === ev.chat.id) {
            this._agentChat.title = ev.chat.title;
          }
          this._updateAgentHeaderTitle();
          this._renderAgentSidebarOnly();
        } else if (ev.event === "delta") {
          this._agentStreamText += ev.text || "";
          const el = this.shadowRoot.getElementById("ag-stream-body");
          if (el) {
            el.innerHTML = `${this._renderMarkdown(this._agentStreamText)}<span class="acursor"></span>`;
            this._scrollAgentBottom(true);
          }
        } else if (ev.event === "done") {
          this._stopAgentStream();
          if (ev.message && this._agentChat) {
            this._agentChat.messages = [...(this._agentChat.messages || []), ev.message];
          }
          if (ev.chat) {
            this._upsertAgentSummary(ev.chat);
            if (this._agentChat && this._agentChat.id === ev.chat.id) {
              this._agentChat.title = ev.chat.title;
            }
          }
          this._renderMain();
          this._scrollAgentBottom();
          this.shadowRoot.getElementById("ag-input")?.focus();
        } else if (ev.event === "error") {
          this._stopAgentStream();
          this._toast(ev.error || this._t("Fehler bei der Antwort.", "Reply failed."), true);
          this._renderMain();
        }
      }, payload);
      this._agentUnsub = unsub;
    } catch (e) {
      this._stopAgentStream();
      this._toast(`Agent: ${e.message || e}`, true);
      this._renderMain();
    }
  }

  _upsertAgentSummary(summary) {
    const idx = this._agentChats.findIndex((c) => c.id === summary.id);
    if (idx >= 0) this._agentChats.splice(idx, 1);
    this._agentChats.unshift(summary);
  }

  _updateAgentHeaderTitle() {
    const el = this.shadowRoot.getElementById("ag-title");
    if (el && this._agentChat) el.textContent = this._agentChat.title;
  }

  _renderAgentSidebarOnly() {
    const el = this.shadowRoot.getElementById("ag-chat-list");
    if (el) el.innerHTML = this._agentChatListHtml();
  }

  _scrollAgentBottom(onlyIfNear = false) {
    requestAnimationFrame(() => {
      const box = this.shadowRoot.getElementById("ag-msgs");
      if (!box) return;
      if (onlyIfNear) {
        const dist = box.scrollHeight - box.scrollTop - box.clientHeight;
        if (dist > 140) return;
      }
      box.scrollTop = box.scrollHeight;
    });
  }

  async _handleUploadFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    for (const file of files) {
      if (file.type && file.type.startsWith("image/")) {
        if (this._agentPendingImgs.length >= 4) {
          this._toast(this._t("Maximal 4 Bilder pro Nachricht.", "Maximum 4 images per message."), true);
          continue;
        }
        try {
          const compressed = await this._compressImage(file);
          this._agentPendingImgs.push(compressed);
        } catch (_e) {
          this._toast(this._t("Bild konnte nicht gelesen werden.", "Could not read image."), true);
        }
      } else {
        if (this._agentPendingFiles.length >= 5) {
          this._toast(this._t("Maximal 5 Dateien pro Nachricht.", "Maximum 5 files per message."), true);
          continue;
        }
        if (file.size > 512 * 1024) {
          this._toast(
            this._t(`${file.name} ist größer als 512 KB.`, `${file.name} exceeds 512 KB.`),
            true
          );
          continue;
        }
        try {
          const content = await file.text();
          if (content.includes("\u0000")) {
            this._toast(
              this._t(
                `${file.name} scheint eine Binärdatei zu sein — nur Text/Skripte oder Bilder werden unterstützt.`,
                `${file.name} looks like a binary file — only text/scripts or images are supported.`
              ),
              true
            );
            continue;
          }
          const ext = (file.name.split(".").pop() || "").toLowerCase();
          this._agentPendingFiles.push({
            name: file.name,
            content,
            size: file.size,
            ext,
          });
        } catch (_e) {
          this._toast(this._t(`Datei ${file.name} konnte nicht gelesen werden.`, `Could not read ${file.name}.`), true);
        }
      }
    }
    this._renderPendingAttachmentsOnly();
  }

  _compressImage(file) {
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

  _renderPendingAttachmentsOnly() {
    const slot = this.shadowRoot.getElementById("ag-attach-strip");
    if (!slot) return;
    slot.innerHTML = this._pendingAttachmentsHtml();
  }

  _pendingAttachmentsHtml() {
    if (!this._agentPendingImgs.length && !this._agentPendingFiles.length) return "";
    const imgs = this._agentPendingImgs
      .map(
        (img, i) => `<div class="img-thumb"><img src="${img.thumb}" alt="upload"><button type="button" data-act="ag-img-rm" data-i="${i}" title="${this._t("Entfernen", "Remove")}">×</button></div>`
      )
      .join("");
    const files = this._agentPendingFiles
      .map(
        (f, i) => `<div class="file-chip">${icon("M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8zM14 2v6h6", 14)}<span class="fname" title="${esc(f.name)}">${esc(f.name)}</span><small>${esc(fmtBytes(f.size))}</small><button type="button" data-act="ag-file-rm" data-i="${i}" title="${this._t("Entfernen", "Remove")}">×</button></div>`
      )
      .join("");
    return `<div class="attach-strip">${imgs}${files}</div>`;
  }

  _renderMarkdown(raw) {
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
          const idx = this._codeBlocks.push(p.val) - 1;
          return `<div class="codeblk"><div class="codehead"><span>${esc(p.lang)}</span><button type="button" class="btn ghost sm" data-act="copy-code" data-idx="${idx}">${this._t("Kopieren", "Copy")}</button></div><pre><code>${esc(p.val)}</code></pre></div>`;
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

  async _copyText(text) {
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

  // ── Shell & Header ─────────────────────────────────────────────────────

  _renderShell() {
    this.shadowRoot.innerHTML = `
      <style>${STYLE}</style>
      <div class="page-wrap">
        <header>
          <button class="menu" data-act="menu" title="${this._t("Menü", "Menu")}">${icon("M3 6h18M3 12h18M3 18h18", 22)}</button>
          <div class="brand-mark">AI</div>
          <div class="brand">
            <h1>AI Studio</h1>
            <small id="sub">AI Plugin &amp; AI Core Control Center</small>
          </div>
          <div class="hspace"></div>
          <span id="entrysel"></span>
          <button type="button" class="pill agent-btn" id="hagent" data-act="toggle-agent"></button>
          <button type="button" class="pill theme-btn" id="htheme" data-act="toggle-theme" title="${this._t("Design wechseln", "Switch theme")}"></button>
          <span class="pill" id="hcore"><span class="dot"></span>Core</span>
          <span class="pill" id="hstatus"><span class="dot"></span>${this._t("Verbinde", "Linking")}</span>
        </header>
        <nav id="nav"></nav>
        <main id="main"><div class="loading">${this._t("Initialisiere AI Studio…", "Initialising AI Studio…")}</div></main>
      </div>
      <div id="savebar"></div>
      <div id="toast"></div>
      <div id="modal-slot"></div>`;
    const root = this.shadowRoot;
    root.addEventListener("click", (e) => this._onClick(e));
    root.addEventListener("input", (e) => this._onInput(e, false));
    root.addEventListener("change", (e) => this._onInput(e, true));
    root.addEventListener("keydown", (e) => this._onKeyDown(e));
    root.addEventListener("paste", (e) => this._onPaste(e));
    root.addEventListener("dragover", (e) => {
      if (!this._agentMode) return;
      const pane = e.target.closest?.(".agent-main");
      if (pane) {
        e.preventDefault();
        pane.classList.add("drag-over");
      }
    });
    root.addEventListener("dragleave", (e) => {
      const pane = e.target.closest?.(".agent-main");
      if (pane && !pane.contains(e.relatedTarget)) pane.classList.remove("drag-over");
    });
    root.addEventListener("drop", (e) => {
      if (!this._agentMode) return;
      const pane = e.target.closest?.(".agent-main");
      if (!pane) return;
      e.preventDefault();
      pane.classList.remove("drag-over");
      if (e.dataTransfer?.files?.length) this._handleUploadFiles(e.dataTransfer.files);
    });
  }

  _fatal(e) {
    this.shadowRoot.getElementById("main").innerHTML =
      `<div class="card"><h2>Offline</h2><div class="sub">${esc(e.message || e)}</div></div>`;
  }

  _render() {
    this._renderNav();
    this._renderHeaderStatus();
    this._renderMain();
  }

  _renderNav() {
    const nav = this.shadowRoot.getElementById("nav");
    nav.innerHTML = TABS.map((t) => {
      const dirty = this._tabDirty(t.id);
      return `<button data-tab="${t.id}" class="${this._tab === t.id ? "on" : ""}">${icon(t.icon, 16)}${t.label}${dirty ? '<span class="badge"></span>' : ""}</button>`;
    }).join("");
    const sel = this.shadowRoot.getElementById("entrysel");
    if (this._entries.length > 1) {
      sel.innerHTML = `<select class="entry" data-act="entry">${this._entries
        .map((e) => `<option value="${esc(e.entry_id)}" ${e.entry_id === this._entryId ? "selected" : ""}>${esc(e.title)}</option>`)
        .join("")}</select>`;
    } else {
      sel.innerHTML = "";
    }
  }

  _health() {
    const s = this._status;
    if (!s || s.error) return ["bad", this._t("Kein Link", "No link")];
    if (s.offline_for_s > 0) return ["warn", this._t("Assist Fallback", "Assist fallback")];
    if (!s.health || !s.health.reachable) return ["bad", this._t("Modell Offline", "Model offline")];
    if (s.health.model_listed === false) return ["warn", this._t("Modell fehlt", "Model missing")];
    return ["ok", "Online"];
  }

  _renderHeaderStatus() {
    this._renderThemeButton();
    this._renderAgentButton();

    const [cls, text] = this._health();
    const el = this.shadowRoot.getElementById("hstatus");
    if (el) el.innerHTML = `<span class="dot ${cls}"></span>${esc(text)}`;

    const cel = this.shadowRoot.getElementById("hcore");
    if (cel) {
      if (!this._coreEnabled()) {
        cel.innerHTML = `<span class="dot"></span>${this._t("Core Aus", "Core Off")}`;
      } else if (this._coreStatus?.online) {
        const ol = this._coreStatus.data?.ollama;
        const label = ol?.active_model_loaded ? "Core · VRAM" : "Core · Online";
        cel.innerHTML = `<span class="dot cyan"></span>${label}`;
      } else {
        cel.innerHTML = `<span class="dot warn"></span>${this._t("Core Schläft", "Core Sleeping")}`;
      }
    }

    const sub = this.shadowRoot.getElementById("sub");
    if (sub && this._status) {
      const ver = this._status.version ? `v${this._status.version}` : "";
      const mod = this._status.model || this._t("kein Modell", "no model");
      sub.textContent = `${mod}${ver ? ` · ${ver}` : ""}`;
    }
  }

  _renderMain() {
    const main = this.shadowRoot.getElementById("main");
    if (!main || !this._settings) return;
    if (this._agentMode) {
      this._codeBlocks = [];
      main.innerHTML = this._viewAgent();
      this._renderSaveBar();
      return;
    }
    const scrollY = this.scrollTop;
    const views = {
      studio: () => this._viewStudio(),
      aicore: () => this._viewAICore(),
      model: () => this._viewModel(),
      dialog: () => this._viewDialog(),
      voice: () => this._viewVoice(),
      memory: () => this._viewMemory(),
      tools: () => this._viewTools(),
    };
    main.innerHTML = (views[this._tab] || views.studio)();
    this.scrollTop = scrollY;
    this._renderSaveBar();
  }

  _renderSaveBar() {
    const bar = this.shadowRoot.getElementById("savebar");
    if (this._agentMode) {
      bar.innerHTML = "";
      return;
    }
    const dirty = Object.keys(this._edits).filter((k) => Object.keys(this._edits[k]).length);
    const mcpDirty = this._mcpDirty();
    if (!dirty.length && !mcpDirty) {
      bar.innerHTML = "";
      return;
    }
    const names = dirty.map((d) => (this._settings[d] && this._settings[d].title) || d);
    if (mcpDirty) names.push(this._t("MCP-Server", "MCP servers"));
    bar.innerHTML = `<div class="savebar">
      <span>${this._t("Ungespeichert", "Unsaved")}</span>
      <div class="small">${esc(names.join(" · "))}</div>
      <button class="btn ghost sm" data-act="discard">${this._t("Verwerfen", "Discard")}</button>
      <button class="btn sm" data-act="saveall" ${this._busy ? "disabled" : ""}>${this._busy ? this._t("Speichere…", "Saving…") : this._t("Speichern", "Save")}</button>
    </div>`;
  }

  _tabDirty(tab) {
    const map = {
      aicore: ["ai_core"],
      model: ["provider", "llm_settings"],
      dialog: ["vision_audio", "system_fallback"],
      voice: ["voice"],
      memory: ["memory"],
      tools: ["tools", "web_search", "admin_mcp"],
    };
    if (tab === "tools" && this._mcpDirty()) return true;
    return (map[tab] || []).some((s) => this._edits[s] && Object.keys(this._edits[s]).length);
  }

  // ── VIEW 0: AGENT / CHAT ───────────────────────────────────────────────

  _viewAgent() {
    const isDe = this._isDe();
    const chat = this._agentChat;
    const msgs = chat?.messages || [];
    const activeEntry = this._entries.find((e) => e.entry_id === this._entryId);
    const modelLabel = this._status?.model || activeEntry?.model || "";

    const msgHtml = msgs
      .map((m) => {
        const imgs = (m.images || []).length
          ? `<div class="amsg-imgs">${m.images.map((src) => `<img src="${src}" alt="attachment">`).join("")}</div>`
          : "";
        const files = (m.files || []).length
          ? `<div class="amsg-files">${m.files
              .map(
                (f) => `<span class="file-badge">${icon("M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8zM14 2v6h6", 13)}<span>${esc(f.name)}</span>${f.size ? `<small>${esc(fmtBytes(f.size))}</small>` : ""}</span>`
              )
              .join("")}</div>`
          : "";
        if (m.role === "user") {
          return `<div class="amsg user">
            <div class="abubble">${imgs}${files}${esc(m.text || "")}</div>
            <div class="ameta">
              ${m.ephemeral ? `<span class="chip a">[Chat]</span>` : ""}
              <span>${esc(ago(m.time, isDe))}</span>
            </div>
          </div>`;
        }
        const tools = (m.tools || []).map((x) => `<span class="chip">${esc(x)}</span>`).join("");
        const sgs = (m.safeguards || []).map((x) => `<span class="chip a">⚠ ${esc(x)}</span>`).join("");
        return `<div class="amsg assistant">
          <div class="abubble">${this._renderMarkdown(m.text || "")}</div>
          <div class="ameta">
            ${m.seconds != null ? `<span>${esc(m.seconds)}s</span>` : ""}
            ${m.ephemeral ? `<span class="chip a">[Chat]</span>` : ""}
            ${tools}${sgs}
          </div>
        </div>`;
      })
      .join("");

    const streamHtml = this._agentStreaming
      ? `<div class="amsg assistant">
          <div class="abubble" id="ag-stream-body">${this._agentStreamText ? this._renderMarkdown(this._agentStreamText) : `<span class="small">${this._t("Denkt nach…", "Thinking…")}</span>`}<span class="acursor"></span></div>
        </div>`
      : "";

    return `
      <div class="agent-shell ${this._agentSideOpen ? "side-open" : ""}">
        <aside class="agent-side">
          <div class="agent-side-head">
            <button type="button" class="btn" style="width:100%;" data-act="ag-new">+ ${this._t("Neuer Chat", "New Chat")}</button>
          </div>
          <div class="agent-chat-list" id="ag-chat-list">${this._agentChatListHtml()}</div>
        </aside>

        <section class="agent-main">
          <div class="agent-top">
            <button type="button" class="btn ghost sm agent-side-toggle" data-act="ag-side">${icon("M3 6h18M3 12h18M3 18h18", 15)}</button>
            <div class="agent-title-wrap">
              <div class="agent-title" id="ag-title">${esc(chat?.title || this._t("Neuer Chat", "New Chat"))}</div>
              ${chat?.id ? `<button type="button" class="x edit" data-act="ag-rename" data-id="${esc(chat.id)}" title="${this._t("Chat umbenennen", "Rename chat")}">✎</button>` : ""}
            </div>
            ${modelLabel ? `<span class="chip x">${esc(modelLabel)}</span>` : ""}
            <label class="mem-pill ${this._agentMemory ? "" : "off"}" title="${this._t(
              "An: Gespräch wird normal ins Tagebuch archiviert. Aus: sendet [Chat]-Präfix (flüchtig für AI Core).",
              "On: archived normally to diary. Off: prepends [Chat] prefix (ephemeral for AI Core)."
            )}">
              <span>${this._agentMemory ? this._t("Gedächtnis", "Memory") : "[Chat]"}</span>
              <span class="switch"><input type="checkbox" id="ag-mem-toggle" ${this._agentMemory ? "checked" : ""}><i></i></span>
            </label>
            <button type="button" class="agent-gear-btn" data-act="ag-settings" title="${this._t("Chat-Speicher & Limits", "Chat storage & limits")}">${icon("M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 01-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09a1.65 1.65 0 00-1-1.51 1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09a1.65 1.65 0 001.51-1 1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z", 15)}</button>
          </div>

          <div class="agent-msgs" id="ag-msgs">
            ${msgs.length || this._agentStreaming
              ? `${msgHtml}${streamHtml}`
              : `<div class="agent-empty">
                  <h3>${esc(activeEntry?.title || "Agent")}</h3>
                  <div>${this._t(
                    "Mehrzeiliger Chat direkt über dein AI Plugin — inkl. Smart-Home-Tools, Bildanalyse, Skript-Upload und Code-Formatierung.",
                    "Multiline chat powered directly by your AI Plugin — with smart-home tools, vision, script uploads, and code formatting."
                  )}</div>
                  <div class="small">${this._t(
                    "Tipp: Bilder oder Skripte (.yaml, .py, .sh, .json, .txt) per Button, Drag & Drop oder Strg+V anhängen.",
                    "Tip: attach images or scripts (.yaml, .py, .sh, .json, .txt) via button, drag & drop, or Ctrl+V."
                  )}</div>
                </div>`}
          </div>

          <div class="agent-comp">
            <div id="ag-attach-strip">${this._pendingAttachmentsHtml()}</div>
            <textarea id="ag-input" rows="2" placeholder="${this._t("Nachricht schreiben… (Enter sendet · Shift+Enter neue Zeile)", "Write a message… (Enter to send · Shift+Enter for newline)")}">${esc(this._agentDraft)}</textarea>
            <input type="file" id="ag-file" accept="image/*,.yaml,.yml,.py,.js,.mjs,.ts,.tsx,.jsx,.json,.sh,.bash,.zsh,.ps1,.txt,.md,.log,.csv,.xml,.toml,.ini,.cfg,.conf,.sql,.html,.css" multiple style="display:none;">
            <div class="agent-bar">
              <button type="button" class="btn ghost sm" data-act="ag-img-pick" ${this._agentStreaming ? "disabled" : ""}>${icon("M21.44 11.05l-9.19 9.19a6 6 0 01-8.49-8.49l9.19-9.19a4 4 0 015.66 5.66l-9.2 9.19a2 2 0 01-2.83-2.83l8.49-8.48", 14)}${this._t("Datei / Bild", "File / Image")}</button>
              <span class="agent-hint">${this._t("Strg+V oder Drag & Drop", "Ctrl+V or drag & drop")}</span>
              <div class="hspace"></div>
              ${this._agentStreaming
                ? `<button type="button" class="btn danger sm" data-act="ag-stop">${this._t("Stopp", "Stop")}</button>`
                : `<button type="button" class="btn sm" data-act="ag-send">${this._t("Senden", "Send")}</button>`}
            </div>
          </div>
        </section>
      </div>`;
  }

  _agentChatListHtml() {
    const isDe = this._isDe();
    if (!this._agentChats.length) {
      return `<div class="empty">${this._t("Noch keine Chats", "No chats yet")}</div>`;
    }
    return this._agentChats
      .map(
        (c) => `<div class="achat-row ${this._agentChat?.id === c.id ? "on" : ""}" data-act="ag-select" data-id="${esc(c.id)}">
          <div class="achat-info">
            <div class="achat-title">${esc(c.title)}</div>
            <div class="achat-sub">
              <span>${esc(ago(c.updated_at, isDe))}</span>
              ${c.memory === false ? `<span style="color:var(--amber);">[Chat]</span>` : ""}
            </div>
          </div>
          <button type="button" class="x edit achat-act" data-act="ag-rename" data-id="${esc(c.id)}" title="${this._t("Umbenennen", "Rename")}">✎</button>
          <button type="button" class="x achat-act" data-act="ag-del" data-id="${esc(c.id)}" title="${this._t("Löschen", "Delete")}">×</button>
        </div>`
      )
      .join("");
  }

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
        <div class="tile"><b>${s.tools_builtin}+${s.mcp.tools}</b><span>Tools HA+MCP</span></div>
        <div class="tile"><b>${s.mcp.connected}/${s.mcp.total}</b><span>${this._t("MCP Aktiv", "MCP linked")}</span></div>
        <div class="tile m"><b>${s.voice.enabled ? s.voice.people : this._t("aus", "off")}</b><span>${this._t("Stimmen", "Voices")}</span></div>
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
  }

  _renderCoreQuickCard() {
    const cs = this._coreStatus;
    if (!this._coreEnabled()) {
      return `<div class="card">
        <h2>AI Core Bridge</h2>
        <div class="sub">${this._t(
          "Kein externer AI-Core-Server verbunden. Du kannst jederzeit einen eigenen Endpunkt im Tab „AI Core“ anbinden.",
          "No external AI Core server connected. You can link any compatible endpoint in the 'AI Core' tab at any time."
        )}</div>
        <button class="btn sm" data-tab="aicore">${this._t("AI Core einrichten", "Set up AI Core")}</button>
      </div>`;
    }

    if (!cs || !cs.online) {
      return `<div class="card">
        <h2>${this._t("AI Core · Offline / Schläft", "AI Core · Offline / Sleeping")}</h2>
        <div class="notice amber" style="margin-bottom:12px;">${esc(cs?.error || this._t("AI Core ist aktuell nicht erreichbar.", "AI Core is currently unreachable."))}</div>
        <dl class="kv" style="margin-bottom:12px;">
          <dt>${this._t("Endpunkt", "Endpoint")}</dt><dd>${esc((cs?.url || "") + (cs?.api_prefix || ""))}</dd>
        </dl>
        <div class="row wrap">
          ${cs?.wol_mac ? `<button class="btn mag sm" data-act="core-wol">${this._t("PC aufwecken (Wake-on-LAN)", "Wake host (Wake-on-LAN)")}</button>` : ""}
          <button class="btn ghost sm" data-act="recheck">${this._t("Erneut prüfen", "Check again")}</button>
          <button class="btn ghost sm" data-tab="aicore">${this._t("Einstellungen", "Settings")}</button>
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
        ? this._t(
            `${act.pending_messages} offen · Tagebuch in ${fmtDur(act.archive_countdown_seconds)}`,
            `${act.pending_messages} pending · archive in ${fmtDur(act.archive_countdown_seconds)}`
          )
        : this._t(
            `${act.idle_minutes || 0} min inaktiv · Buffer sauber`,
            `${act.idle_minutes || 0} min idle · buffer clean`
          );

    return `<div class="card">
      <h2>AI Core · Live</h2>
      <div class="linkhead">
        <span class="dot ${d.worker?.status === "busy" ? "warn" : "ok"}"></span>
        <b>${esc(d.worker?.status === "busy" ? d.worker.task || this._t("Arbeitet", "Busy") : this._t("Bereit", "Ready"))}</b>
        <span class="small">Uptime ${fmtDur(d.uptime_seconds)}</span>
        <div class="hspace"></div>
        <button class="btn sm" data-act="core-load">${this._t("VRAM Laden", "Load VRAM")}</button>
        <button class="btn ghost sm" data-act="core-unload">${this._t("Entladen", "Unload")}</button>
      </div>

      <dl class="kv" style="margin:8px 0 12px;">
        <dt>Ollama VRAM</dt>
        <dd>${ol.reachable ? (loaded.length ? `${fmtBytes(ol.vram_used_bytes)} (${loaded.map((m) => m.name).join(", ")})` : this._t("Kalt (0 MB VRAM)", "Cold (0 MB VRAM)")) : "Ollama offline"}</dd>
        <dt>${this._t("Gedächtnis", "Memory")}</dt>
        <dd>${mem.diary_entries || 0} ${this._t("Tagebücher", "diary")} · ${mem.graph_facts || 0} ${this._t("Graph-Fakten", "graph facts")} · ${mem.buffer_total || 0} Buffer</dd>
        <dt>${this._t("Nachtwächter", "Archiver")}</dt><dd>${esc(countdownText)}</dd>
        <dt>${this._t("Letzte Inferenz", "Last inference")}</dt>
        <dd>${inf.total_s != null ? `${inf.total_s}s (TTFT ${inf.ttft_s}s · ${esc(inf.speaker || "?")})` : this._t("noch keine", "none yet")}</dd>
        <dt>${this._t("TTS-Proxy", "TTS Proxy")}</dt>
        <dd>${qwen.enabled ? (qwen.reachable === false ? this._t("Aktiv (Port nicht erreichbar!)", "Active (port unreachable!)") : this._t("Aktiv", "Active")) : this._t("Deaktiviert", "Disabled")}</dd>
      </dl>

      <div class="act-grid">
        <button class="act-tile" data-act="core-action" data-action="archive-now">
          <strong>${this._t("Tagebuch jetzt schreiben", "Archive diary now")}</strong>
          <span>${this._t("Offene Nachrichten sofort auswerten", "Process pending messages immediately")}</span>
        </button>
        <button class="act-tile" data-act="core-action" data-action="push-ha">
          <strong>${this._t("HA-Sensoren syncen", "Sync HA sensors")}</strong>
          <span>${this._t("Stats & Buffer an HA pushen", "Push stats & buffer to HA")}</span>
        </button>
        <button class="act-tile" data-act="core-action" data-action="wake">
          <strong>${this._t("Wake / Bereit", "Wake / Ready")}</strong>
          <span>${this._t("Idle-Timer zurücksetzen", "Reset idle timer")}</span>
        </button>
        <button class="act-tile danger" data-act="core-sleep">
          <strong>${this._t("AI Core schlafen legen", "Put AI Core to sleep")}</strong>
          <span>${this._t("Archiviert & startet", "Archives & triggers")} ${esc(d.security?.sleep_mode || "shutdown")}</span>
        </button>
      </div>
    </div>`;
  }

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
  }

  _viewAICore() {
    const cs = this._coreStatus;
    const online = Boolean(cs?.online);
    const subtabs = [
      ["config", this._t("Konfiguration & Modelle", "Config & Models")],
      ["prompt", this._t("System-Prompt & Persona", "System Prompt & Persona")],
      ["security", this._t("Sicherheit & Secrets", "Security & Secrets")],
      ["logs", this._t("Live-Logs", "Live Logs")],
    ];

    const subBar = `<div class="subtabs wide">${subtabs
      .map(
        ([id, lbl]) =>
          `<button type="button" class="subtab ${this._coreSub === id ? "on" : ""}" data-act="core-sub" data-sub="${id}">${esc(lbl)}</button>`
      )
      .join("")}</div>`;

    const connCard = this._renderSection("ai_core", "AI Core Bridge");

    if (!this._coreEnabled()) {
      return `${connCard}
        <div class="card">
          <h2>${this._t("Bridge deaktiviert", "Bridge disabled")}</h2>
          <div class="sub">${this._t(
            "Aktiviere oben den AI-Core-Schalter, trage URL und Admin-API-Key ein und speichere unten.",
            "Enable the AI Core toggle above, enter URL and Admin API Key, then save below."
          )}</div>
        </div>`;
    }

    if (!online) {
      return `${connCard}
        <div class="card">
          <h2>${this._t("Verbindungsstatus", "Connection status")}</h2>
          <div class="notice amber" style="margin-bottom:12px;">${esc(cs?.error || this._t("AI Core antwortet nicht.", "AI Core is not responding."))}</div>
          <div class="row wrap">
            ${cs?.wol_mac ? `<button class="btn mag sm" data-act="core-wol">${this._t("PC per Wake-on-LAN starten", "Wake PC via Wake-on-LAN")}</button>` : ""}
            <button class="btn ghost sm" data-act="core-refresh">${this._t("Verbindung testen", "Test connection")}</button>
          </div>
        </div>`;
    }

    let body = "";
    if (this._coreSub === "config") body = this._viewAICoreConfig();
    else if (this._coreSub === "prompt") body = this._viewAICorePrompt();
    else if (this._coreSub === "security") body = this._viewAICoreSecurity();
    else if (this._coreSub === "logs") body = this._viewAICoreLogs();

    return `${connCard}${subBar}${body}`;
  }

  _viewAICoreConfig() {
    const cfg = this._coreConfig;
    if (!cfg) return `<div class="loading">${this._t("Lade AI-Core-Konfiguration…", "Loading AI Core config…")}</div>`;
    const models = this._coreModels || [];
    const modelOptions = models.length
      ? models
          .map(
            (m) =>
              `<option value="${esc(m.name)}" ${m.name === cfg.model ? "selected" : ""}>${esc(m.name)}${m.size ? ` (${fmtBytes(m.size)})` : ""}</option>`
          )
          .join("")
      : `<option value="${esc(cfg.model || "")}">${esc(cfg.model || "")}</option>`;

    return `
      ${this._coreRestartFields.length ? `<div class="notice amber wide">${this._t("Neustart von AI Core erforderlich für:", "AI Core restart required for:")} <b>${esc(this._coreRestartFields.join(", "))}</b></div>` : ""}
      <div class="cols">
        <div class="card">
          <h2>${this._t("Modell & Inferenz", "Model & Inference")}</h2>
          <div class="form-grid">
            <div class="fg full">
              <label>${this._t("Aktives Ollama-Modell", "Active Ollama model")}</label>
              <select id="cc-model">${modelOptions}</select>
            </div>
            <div class="fg">
              <label>Keep-Alive</label>
              <input id="cc-keepalive" type="text" value="${esc(cfg.keep_alive ?? "30m")}" placeholder="30m / -1">
            </div>
            <div class="fg">
              <label>Temperature</label>
              <input id="cc-temp" type="number" step="0.05" min="0" max="2" value="${esc(cfg.temperature ?? 0.7)}">
            </div>
            <div class="fg">
              <label>Num Ctx (Kontext)</label>
              <input id="cc-ctx" type="number" step="512" min="1024" max="131072" value="${esc(cfg.num_ctx ?? 8192)}">
            </div>
            <div class="fg">
              <label>Max Tokens</label>
              <input id="cc-maxtok" type="number" step="64" min="64" max="32768" value="${esc(cfg.max_tokens ?? 1024)}">
            </div>
            <div class="fg">
              <label>Recent History Limit</label>
              <input id="cc-hist" type="number" min="0" max="100" value="${esc(cfg.recent_history_limit ?? 12)}">
            </div>
            <div class="fg">
              <label>${this._t("Archiv-Idle (Minuten)", "Archive idle (minutes)")}</label>
              <input id="cc-idle" type="number" min="1" max="1440" value="${esc(cfg.archive_idle_minutes ?? 20)}">
            </div>
          </div>
          <div class="row wrap" style="margin-top:14px;">
            <button class="btn sm" data-act="core-save-cfg">${this._t("AI Core Config speichern", "Save AI Core config")}</button>
            <button class="btn ghost sm" data-act="core-refresh">${this._t("Neu laden", "Reload")}</button>
          </div>
        </div>

        <div class="card">
          <h2>${this._t("Schnelltest & Dienste", "Quick test & Services")}</h2>
          <div class="sub">${this._t("Testet eine direkte Antwort über AI Core inklusive Latenzmessung.", "Runs a direct test turn through AI Core with latency measurement.")}</div>
          <div class="row" style="margin-bottom:10px;">
            <input id="cc-test-msg" type="text" value="Sag kurz Hallo in einem Satz." placeholder="${this._t("Testnachricht…", "Test prompt…")}">
            <button class="btn sm" data-act="core-test">${this._t("Testen", "Test")}</button>
          </div>
          ${this._coreTestResult ? `<div class="notice cyan" style="margin-bottom:12px;"><b>${esc(this._coreTestResult.seconds ?? "?")}s:</b> ${esc(this._coreTestResult.reply || this._coreTestResult.error || "")}</div>` : ""}
          <div class="row wrap">
            <button class="btn ghost sm" data-act="core-manifest">${this._t("HA-Manifest anzeigen", "Show HA manifest")}</button>
            <button class="btn danger sm" data-act="core-restart">${this._t("AI Core neu starten", "Restart AI Core")}</button>
          </div>
          ${this._coreManifest ? `<pre class="manifest" style="margin-top:12px;">${esc(JSON.stringify(this._coreManifest, null, 2))}</pre>` : ""}
        </div>
      </div>`;
  }

  _viewAICorePrompt() {
    const cfg = this._coreConfig;
    if (!cfg) return `<div class="loading">${this._t("Lade Prompts…", "Loading prompts…")}</div>`;
    return `
      <div class="card">
        <h2>${this._t("System-Prompt & Tagebuch-Prompt", "System Prompt & Diary Prompt")}</h2>
        <div class="sub">${this._t("Verfügbare Platzhalter:", "Available placeholders:")} ${PROMPT_PLACEHOLDERS.map((p) => `<code class="inline">${esc(p)}</code>`).join(" ")}</div>
        <div class="fg full" style="margin-bottom:12px;">
          <label>System Prompt</label>
          <textarea id="cc-sys-prompt" style="min-height:220px;">${esc(cfg.system_prompt || "")}</textarea>
        </div>
        <div class="fg full" style="margin-bottom:14px;">
          <label>${this._t("Nachtwächter / Tagebuch-Prompt", "Archiver / Diary Prompt")}</label>
          <textarea id="cc-diary-prompt" style="min-height:140px;">${esc(cfg.diary_prompt || "")}</textarea>
        </div>
        <button class="btn sm" data-act="core-save-prompts">${this._t("Prompts speichern", "Save prompts")}</button>
      </div>`;
  }

  _viewAICoreSecurity() {
    const cfg = this._coreConfig || {};
    const sec = this._coreSecrets || {};
    const keys = Object.keys(sec);
    return `
      <div class="cols">
        <div class="card">
          <h2>${this._t("Zugriff & Sleep-Modus", "Access & Sleep Mode")}</h2>
          <div class="form-grid">
            <div class="fg">
              <label>Sleep Mode</label>
              <select id="cc-sleep-mode">
                ${["shutdown", "suspend", "hibernate", "none"]
                  .map((m) => `<option value="${m}" ${(cfg.sleep_mode || "shutdown") === m ? "selected" : ""}>${m}</option>`)
                  .join("")}
              </select>
            </div>
            <div class="fg">
              <label>${this._t("Auto-Sleep (Minuten, 0 = aus)", "Auto-sleep (minutes, 0 = off)")}</label>
              <input id="cc-sleep-min" type="number" min="0" max="1440" value="${esc(cfg.auto_sleep_minutes ?? 0)}">
            </div>
          </div>
          <div class="row wrap" style="margin-top:14px;">
            <button class="btn sm" data-act="core-save-sec">${this._t("Sicherheit speichern", "Save security")}</button>
            <button class="btn danger sm" data-act="core-rotate-key">${this._t("Admin-API-Key rotieren", "Rotate Admin API Key")}</button>
          </div>
          ${this._rotatedKey ? `<div class="notice amber" style="margin-top:12px;">${this._t("Neuer Key (auch im AI Plugin aktualisiert):", "New key (also updated in AI Plugin):")} <code class="inline">${esc(this._rotatedKey)}</code></div>` : ""}
        </div>

        <div class="card">
          <h2>${this._t("Gespeicherte Secrets (.env)", "Stored Secrets (.env)")}</h2>
          <div class="sub">${this._t("Werte sind maskiert und können hier überschrieben werden.", "Values are masked and can be overwritten here.")}</div>
          <div class="list">
            ${keys.length
              ? keys
                  .map(
                    (k) => `<div class="item">
                      <div class="grow">
                        <div class="t"><b>${esc(k)}</b> <span>${esc(sec[k] || "•••")}</span></div>
                        <input type="password" data-secret-key="${esc(k)}" placeholder="${this._t("Neuen Wert eingeben…", "Enter new value…")}">
                      </div>
                      <button class="btn ghost sm" data-act="core-save-secret" data-key="${esc(k)}">${this._t("Setzen", "Set")}</button>
                    </div>`
                  )
                  .join("")
              : `<div class="empty">${this._t("Keine Secrets gemeldet", "No secrets reported")}</div>`}
          </div>
        </div>
      </div>`;
  }

  _viewAICoreLogs() {
    return `
      <div class="card">
        <h2>${this._t("AI Core Live-Logs", "AI Core Live Logs")}</h2>
        <div class="row wrap" style="margin-bottom:10px;">
          <input id="clog-q" type="text" style="max-width:260px;" value="${esc(this._logFilter)}" placeholder="${this._t("Logs filtern…", "Filter logs…")}">
          <select id="clog-lvl" style="max-width:140px;">
            ${["ALL", "INFO", "WARN", "ERROR"]
              .map((l) => `<option value="${l}" ${this._logLevel === l ? "selected" : ""}>${l}</option>`)
              .join("")}
          </select>
          <button class="btn ghost sm" data-act="core-refresh">${this._t("Aktualisieren", "Refresh")}</button>
        </div>
        <div class="logbox" id="clog-box">${this._coreLogsHtml()}</div>
      </div>`;
  }

  _coreLogsHtml() {
    const q = this._logFilter.toLowerCase();
    const lvl = this._logLevel;
    const filtered = (this._coreLogs || []).filter((e) => {
      if (lvl !== "ALL" && String(e.level || "").toUpperCase() !== lvl) return false;
      if (q && !`${e.tag || ""} ${e.message || ""}`.toLowerCase().includes(q)) return false;
      return true;
    });
    if (!filtered.length) return `<div class="empty">${this._t("Keine Log-Einträge", "No log entries")}</div>`;
    return filtered
      .map(
        (e) =>
          `<div class="lline ${esc(e.level || "INFO")}"><span class="ts">${esc(e.time || "")}</span><span class="tg">[${esc(e.tag || e.level || "LOG")}]</span><span class="mg">${esc(e.message || "")}</span></div>`
      )
      .join("");
  }

  _renderCoreLogsOnly() {
    const box = this.shadowRoot?.getElementById("clog-box");
    if (box) box.innerHTML = this._coreLogsHtml();
  }

  // ── VIEW 3: MODEL ──────────────────────────────────────────────────────

  _viewModel() {
    return `<div class="cols">
      ${this._renderSection("provider", this._t("Provider & Verbindung", "Provider & Connection"))}
      ${this._renderSection("llm_settings", this._t("LLM-Parameter", "LLM Parameters"))}
    </div>`;
  }

  // ── VIEW 4: DIALOG ─────────────────────────────────────────────────────

  _viewDialog() {
    return `<div class="cols">
      ${this._renderSection("vision_audio", this._t("Vision & Audio", "Vision & Audio"))}
      ${this._renderSection("system_fallback", this._t("System & Fallback", "System & Fallback"))}
    </div>`;
  }

  // ── VIEW 5: VOICE ──────────────────────────────────────────────────────

  _viewVoice() {
    const v = this._voice;
    const people = v?.people || [];
    const speakers = v?.speakers || [];
    return `<div class="cols">
      ${this._renderSection("voice", this._t("Stimmerkennung & Ausgabe", "Voice Recognition & Output"))}
      <div class="card">
        <h2>${this._t("Registrierte Personen", "Enrolled People")}</h2>
        <div class="sub">${this._t("Stimmprofile für automatische Sprechererkennung.", "Voice profiles for automatic speaker identification.")}</div>
        ${people.length
          ? `<div class="people">${people
              .map(
                (p) => `<div class="person">
                  <div class="head">
                    <div class="avatar ${p.enrolled ? "" : "off"}">${esc((p.name || "?")[0].toUpperCase())}</div>
                    <div class="grow">
                      <b>${esc(p.name)}</b>
                      <div class="small">${p.enrolled ? this._t("Stimmprofil aktiv", "Voiceprint active") : this._t("Nicht eingelernt", "Not enrolled")}</div>
                    </div>
                  </div>
                  ${p.enrolled ? `<button class="btn danger sm" data-act="voice-clear" data-person="${esc(p.id || p.name)}">${this._t("Stimmprofil löschen", "Clear voiceprint")}</button>` : ""}
                </div>`
              )
              .join("")}</div>`
          : `<div class="empty">${this._t("Keine Personen gefunden", "No people found")}</div>`}
        ${speakers.length ? `<div class="small" style="margin-top:12px;">${this._t("Bekannte Sprecher:", "Known speakers:")} ${esc(speakers.join(", "))}</div>` : ""}
      </div>
    </div>`;
  }

  // ── VIEW 6: MEMORY ─────────────────────────────────────────────────────

  _viewMemory() {
    const coreOn = this._coreEnabled();
    const tabs = [
      ...(coreOn
        ? [
            ["core_buffer", this._t("AI Core · Kurzzeit-Buffer", "AI Core · Short-Term Buffer")],
            ["core_diary", this._t("AI Core · Tagebuch", "AI Core · Diary")],
            ["core_graph", this._t("AI Core · Wissensgraph", "AI Core · Knowledge Graph")],
          ]
        : []),
      ["plugin", this._t("AI Plugin · Fakten & Notizen", "AI Plugin · Facts & Notes")],
    ];

    const subBar = `<div class="subtabs wide">${tabs
      .map(
        ([id, lbl]) =>
          `<button type="button" class="subtab ${this._memSub === id ? "on" : ""}" data-act="mem-sub" data-sub="${id}">${esc(lbl)}</button>`
      )
      .join("")}</div>`;

    if (this._memSub === "plugin") {
      return `${subBar}<div class="cols">
        ${this._renderSection("memory", this._t("Gedächtnis-Einstellungen", "Memory Settings"))}
        ${this._viewPluginMemoryCard()}
      </div>`;
    }

    return `${subBar}${this._viewCoreMemoryCard()}`;
  }

  _viewCoreMemoryCard() {
    const sub = this._memSub;
    return `
      <div class="card">
        <h2>${esc(
          sub === "core_buffer"
            ? this._t("Kurzzeit-Chat-Buffer", "Short-Term Chat Buffer")
            : sub === "core_diary"
            ? this._t("Langzeit-Tagebuch (Chroma + BM25)", "Long-Term Diary (Chroma + BM25)")
            : this._t("Wissensgraph (KùzuDB)", "Knowledge Graph (KùzuDB)")
        )}</h2>
        <div class="row wrap" style="margin-bottom:12px;">
          <input id="cmem-q" type="text" style="max-width:300px;" value="${esc(this._coreMemSearch)}" placeholder="${this._t("Durchsuchen…", "Search…")}">
          ${sub === "core_buffer"
            ? `<select id="cmem-arch" style="max-width:170px;">
                <option value="all" ${this._coreBufFilter === "all" ? "selected" : ""}>${this._t("Alle Einträge", "All entries")}</option>
                <option value="0" ${this._coreBufFilter === "0" ? "selected" : ""}>${this._t("Nur offene (unarchiviert)", "Pending only")}</option>
                <option value="1" ${this._coreBufFilter === "1" ? "selected" : ""}>${this._t("Nur archivierte", "Archived only")}</option>
              </select>`
            : ""}
          <button class="btn ghost sm" data-act="cmem-refresh">${this._t("Aktualisieren", "Refresh")}</button>
        </div>
        <div id="cmem-list">${this._coreMemListHtml()}</div>
      </div>`;
  }

  _coreMemListHtml() {
    if (this._coreMemError) return `<div class="notice red">${esc(this._coreMemError)}</div>`;
    const data = this._coreMemData;
    if (!data) return `<div class="loading">${this._t("Lade Gedächtnis…", "Loading memory…")}</div>`;
    const items = data.items || [];
    if (!items.length) return `<div class="empty">${this._t("Keine Einträge gefunden", "No entries found")}</div>`;

    if (this._memSub === "core_buffer") {
      return `<div class="list scroll-list">${items
        .map(
          (m) => `<div class="item">
            <div class="grow">
              <div class="t">
                <span class="chip ${m.role === "user" ? "" : "v"}">${esc(m.speaker || m.role)}</span>
                <span>${esc(dateTime(m.timestamp))}</span>
                <span class="chip ${m.archived ? "g" : "a"}">${m.archived ? this._t("archiviert", "archived") : this._t("offen", "pending")}</span>
              </div>
              <div class="msg">${esc(m.content || "")}</div>
            </div>
            <button class="x" data-act="cmem-del-buf" data-id="${esc(m.id)}" title="${this._t("Löschen", "Delete")}">×</button>
          </div>`
        )
        .join("")}</div>`;
    }

    if (this._memSub === "core_diary") {
      return `<div class="list scroll-list">${items
        .map(
          (d) => `<div class="item">
            <div class="grow">
              <div class="t">
                <span class="chip v">${esc(d.date || d.id)}</span>
                ${(d.topics || []).map((t) => `<span class="chip">${esc(t)}</span>`).join("")}
              </div>
              <div class="msg">${esc(d.summary || d.text || "")}</div>
            </div>
            <button class="x" data-act="cmem-del-diary" data-id="${esc(d.id)}" title="${this._t("Löschen", "Delete")}">×</button>
          </div>`
        )
        .join("")}</div>`;
    }

    return `<div class="list scroll-list">${items
      .map(
        (g) => `<div class="triplet">
          <div class="tflow">
            <span class="tnode">${esc(g.subject)}</span>
            <span class="trel">${esc(g.predicate)}</span>
            <span class="tnode">${esc(g.object)}</span>
          </div>
          <button class="x" data-act="cmem-del-graph" data-s="${esc(g.subject)}" data-p="${esc(g.predicate)}" data-o="${esc(g.object)}" title="${this._t("Löschen", "Delete")}">×</button>
        </div>`
      )
      .join("")}</div>`;
  }

  _renderCoreMemListOnly() {
    const el = this.shadowRoot?.getElementById("cmem-list");
    if (el) el.innerHTML = this._coreMemListHtml();
  }

  _viewPluginMemoryCard() {
    const mem = this._memory;
    const facts = mem?.facts || {};
    const owners = Object.keys(facts);
    return `<div class="card">
      <h2>${this._t("Gespeicherte Fakten", "Stored Facts")}</h2>
      <div class="sub">${this._t("Direkt im Home-Assistant-Plugin hinterlegte Fakten pro Person.", "Facts stored directly inside the Home Assistant plugin per person.")}</div>
      ${owners.length
        ? owners
            .map(
              (owner) => `<div class="owner">${esc(owner)}</div>
                <div class="list">${(facts[owner] || [])
                  .map(
                    (f) => `<div class="item">
                      <div class="grow msg">${esc(f.text || f)}</div>
                      <button class="x" data-act="mem-forget" data-owner="${esc(owner)}" data-id="${esc(f.id ?? f)}" title="${this._t("Entfernen", "Forget")}">×</button>
                    </div>`
                  )
                  .join("")}</div>`
            )
            .join("")
        : `<div class="empty">${this._t("Noch keine Fakten gespeichert", "No facts stored yet")}</div>`}
      <div class="addfact">
        <input id="mem-owner" type="text" value="shared" placeholder="shared / Name">
        <input id="mem-text" type="text" placeholder="${this._t("Neuen Fakt merken…", "Remember a new fact…")}">
        <button class="btn sm" data-act="mem-add">${this._t("Merken", "Add")}</button>
      </div>
    </div>`;
  }

  // ── VIEW 7: TOOLS & MCP ────────────────────────────────────────────────

  _viewTools() {
    const servers = this._mcpEdit || [];
    const presets = this._mcp?.presets || [];
    return `
      <div class="cols">
        ${this._renderSection("tools", this._t("Integrierte Tools", "Built-in Tools"))}
        ${this._renderSection("web_search", this._t("Websuche & Admin MCP", "Web Search & Admin MCP"))}
      </div>
      ${this._renderSection("admin_mcp", "Admin MCP Bridge")}
      <div class="card">
        <h2>${this._t("Externe MCP-Server", "External MCP Servers")}</h2>
        <div class="sub">${this._t("Model-Context-Protocol-Server für zusätzliche Werkzeuge.", "Model Context Protocol servers providing external tools.")}</div>
        <div class="row wrap" style="margin-bottom:12px;">
          <button class="btn sm" data-act="mcp-add">+ ${this._t("Server hinzufügen", "Add server")}</button>
          ${presets
            .map(
              (p) =>
                `<button class="btn ghost sm" data-act="mcp-preset" data-preset="${esc(p.id)}">+ ${esc(p.name || p.id)}</button>`
            )
            .join("")}
        </div>
        <div class="list">
          ${servers.length
            ? servers
                .map(
                  (srv, idx) => `<div class="server">
                    <div class="top">
                      <span class="dot ${srv.connected ? "ok" : ""}"></span>
                      <div class="grow"><b>${esc(srv.name || `Server ${idx + 1}`)}</b> · ${esc(srv.transport || "stdio")}</div>
                      <label class="switch"><input type="checkbox" data-mcp="${idx}" data-k="enabled" ${srv.enabled !== false ? "checked" : ""}><i></i></label>
                      <button class="x" data-act="mcp-del" data-i="${idx}" title="${this._t("Entfernen", "Remove")}">×</button>
                    </div>
                    <div class="form-grid">
                      <div class="fg"><label>Name</label><input type="text" data-mcp="${idx}" data-k="name" value="${esc(srv.name || "")}"></div>
                      <div class="fg"><label>Transport</label>
                        <select data-mcp="${idx}" data-k="transport">
                          ${["stdio", "sse", "streamable_http"]
                            .map((tr) => `<option value="${tr}" ${(srv.transport || "stdio") === tr ? "selected" : ""}>${tr}</option>`)
                            .join("")}
                        </select>
                      </div>
                      <div class="fg full"><label>${srv.transport === "stdio" || !srv.transport ? "Command" : "URL"}</label>
                        <input type="text" data-mcp="${idx}" data-k="${srv.transport === "stdio" || !srv.transport ? "command" : "url"}" value="${esc(srv.transport === "stdio" || !srv.transport ? srv.command || "" : srv.url || "")}">
                      </div>
                      ${srv.transport === "stdio" || !srv.transport
                        ? `<div class="fg full"><label>Args (kommagetrennt)</label><input type="text" data-mcp="${idx}" data-k="args" value="${esc((srv.args || []).join(", "))}"></div>`
                        : ""}
                    </div>
                  </div>`
                )
                .join("")
            : `<div class="empty">${this._t("Keine MCP-Server konfiguriert", "No MCP servers configured")}</div>`}
        </div>
      </div>`;
  }

  // ── FORM & SETTINGS HELPERS ────────────────────────────────────────────

  _val(sec, key) {
    if (this._edits[sec] && key in this._edits[sec]) return this._edits[sec][key];
    return this._settings?.[sec]?.values?.[key];
  }

  _setEdit(sec, key, val) {
    const orig = this._settings?.[sec]?.values?.[key];
    if (!this._edits[sec]) this._edits[sec] = {};
    if (val === orig) delete this._edits[sec][key];
    else this._edits[sec][key] = val;
    this._renderNav();
    this._renderSaveBar();
  }

  _fieldLabel(sec, key) {
    const f = (this._settings?.[sec]?.fields || []).find((x) => x.key === key);
    return f?.label || key;
  }

  _renderSection(secId, fallbackTitle) {
    const sec = this._settings?.[secId];
    if (!sec) return "";
    const fields = (sec.fields || []).map((f) => this._renderField(secId, f)).join("");
    return `<div class="card">
      <h2>${esc(sec.title || fallbackTitle)}</h2>
      ${sec.description ? `<div class="sub">${esc(sec.description)}</div>` : ""}
      <div class="fields">${fields}</div>
    </div>`;
  }

  _renderField(sec, f) {
    const val = this._val(sec, f.key);
    const dirty = Boolean(this._edits[sec] && f.key in this._edits[sec]);
    const err = this._errors?.[sec]?.[f.key];
    let control = "";

    if (f.type === "bool") {
      control = `<label class="switch"><input type="checkbox" data-sec="${sec}" data-key="${f.key}" ${val ? "checked" : ""}><i></i></label>`;
    } else if (f.type === "select") {
      control = `<select data-sec="${sec}" data-key="${f.key}">${(f.options || [])
        .map((o) => {
          const ov = typeof o === "object" ? o.value : o;
          const ol = typeof o === "object" ? o.label : o;
          return `<option value="${esc(ov)}" ${String(ov) === String(val ?? "") ? "selected" : ""}>${esc(ol)}</option>`;
        })
        .join("")}</select>`;
    } else if (f.type === "text" || f.multiline) {
      control = `<textarea data-sec="${sec}" data-key="${f.key}">${esc(val ?? "")}</textarea>`;
    } else if (f.type === "int" || f.type === "float" || f.type === "number") {
      control = `<input type="number" step="${f.step ?? (f.type === "float" ? "0.05" : "1")}" ${f.min != null ? `min="${f.min}"` : ""} ${f.max != null ? `max="${f.max}"` : ""} data-sec="${sec}" data-key="${f.key}" data-num="1" value="${esc(val ?? "")}">`;
    } else {
      const secret = f.secret || /key|token|password|secret/i.test(f.key);
      control = `<input type="${secret ? "password" : "text"}" data-sec="${sec}" data-key="${f.key}" value="${esc(val ?? "")}" placeholder="${secret ? "••••••••" : ""}">`;
    }

    const cls = f.type === "bool" ? "field bool" : f.multiline || f.type === "text" ? "field stack" : "field";
    return `<div class="${cls} ${dirty ? "dirty" : ""}">
      <label>${esc(f.label || f.key)}</label>
      ${control}
      ${f.help ? `<div class="help">${esc(f.help)}</div>` : ""}
      ${err ? `<div class="err">${esc(err)}</div>` : ""}
    </div>`;
  }

  _mcpDirty() {
    if (!this._mcp || !this._mcpEdit) return false;
    return JSON.stringify(this._mcp.servers) !== JSON.stringify(this._mcpEdit);
  }

  // ── EVENTS ─────────────────────────────────────────────────────────────

  async _onClick(e) {
    const tabBtn = e.target.closest?.("[data-tab]");
    if (tabBtn && !tabBtn.dataset.act) {
      this._tab = tabBtn.dataset.tab;
      try {
        localStorage.setItem("ai_studio_panel_tab", this._tab);
      } catch (_err) {
        /* ignore */
      }
      if (this._agentMode) {
        this._closeAgentMode();
      } else {
        this._render();
        this._loadTabData();
      }
      return;
    }

    const el = e.target.closest?.("[data-act]");
    if (!el) return;
    const act = el.dataset.act;

    if (act === "menu") {
      this.dispatchEvent(new CustomEvent("hass-toggle-menu", { bubbles: true, composed: true }));
    } else if (act === "toggle-theme") {
      this._applyTheme(this._theme === "home_assistant" ? "ai_studio" : "home_assistant", true);
    } else if (act === "toggle-agent") {
      if (this._agentMode) this._closeAgentMode();
      else await this._openAgentMode();
    } else if (act === "confirm-yes") {
      this._closeConfirm(true);
    } else if (act === "confirm-no") {
      this._closeConfirm(false);
    } else if (act === "rename-cancel") {
      this._closeRenameModal();
    } else if (act === "rename-save") {
      await this._submitRenameModal();
    } else if (act === "ag-settings") {
      await this._openAgentSettingsModal();
    } else if (act === "ag-settings-cancel") {
      this._closeAgentSettingsModal();
    } else if (act === "ag-settings-save") {
      await this._submitAgentSettingsModal();
    } else if (act === "ag-new") {
      await this._newAgentChat();
    } else if (act === "ag-select") {
      await this._selectAgentChat(el.dataset.id);
    } else if (act === "ag-rename") {
      e.stopPropagation();
      this._openRenameModal(el.dataset.id);
    } else if (act === "ag-del") {
      e.stopPropagation();
      await this._deleteAgentChat(el.dataset.id);
    } else if (act === "ag-side") {
      this._agentSideOpen = !this._agentSideOpen;
      this._renderMain();
    } else if (act === "ag-img-pick") {
      this.shadowRoot.getElementById("ag-file")?.click();
    } else if (act === "ag-img-rm") {
      this._agentPendingImgs.splice(Number(el.dataset.i), 1);
      this._renderPendingAttachmentsOnly();
    } else if (act === "ag-file-rm") {
      this._agentPendingFiles.splice(Number(el.dataset.i), 1);
      this._renderPendingAttachmentsOnly();
    } else if (act === "ag-send") {
      await this._sendAgentMessage();
    } else if (act === "ag-stop") {
      this._stopAgentStream();
      this._renderMain();
    } else if (act === "copy-code") {
      const code = this._codeBlocks[Number(el.dataset.idx)] ?? "";
      const ok = await this._copyText(code);
      this._toast(ok ? this._t("Code kopiert.", "Code copied.") : this._t("Kopieren fehlgeschlagen.", "Copy failed."), !ok);
    } else if (act === "discard") {
      this._edits = {};
      this._errors = {};
      if (this._mcp) this._mcpEdit = JSON.parse(JSON.stringify(this._mcp.servers));
      this._render();
    } else if (act === "saveall") {
      await this._saveAll();
    } else if (act === "recheck") {
      await Promise.all([this._loadStatus(), this._loadCoreStatus()]);
      this._renderHeaderStatus();
      this._renderMain();
    } else if (act === "reload") {
      await this._ws("ai_plugin/reload");
      this._toast(this._t("Plugin neu geladen.", "Plugin reloaded."));
      await this._loadAll();
    } else if (act === "core-sub") {
      this._coreSub = el.dataset.sub;
      await this._loadCoreDetails();
    } else if (act === "core-refresh") {
      await this._loadCoreDetails();
    } else if (act === "core-wol") {
      await this._ws("ai_plugin/core/wol");
      this._toast(this._t("Wake-on-LAN Paket gesendet.", "Wake-on-LAN packet sent."));
    } else if (act === "core-load") {
      await this._ws("ai_plugin/core/ollama/load");
      this._toast(this._t("Modell wird in VRAM geladen…", "Loading model into VRAM…"));
      await this._loadCoreStatus();
      this._renderHeaderStatus();
      this._renderMain();
    } else if (act === "core-unload") {
      await this._ws("ai_plugin/core/ollama/unload");
      this._toast(this._t("Modell aus VRAM entladen.", "Model unloaded from VRAM."));
      await this._loadCoreStatus();
      this._renderHeaderStatus();
      this._renderMain();
    } else if (act === "core-action") {
      await this._ws("ai_plugin/core/action", { action: el.dataset.action });
      this._toast(this._t("Aktion ausgeführt.", "Action executed."));
      await this._loadCoreStatus();
      this._renderMain();
    } else if (act === "core-sleep") {
      const ok = await this._confirm(
        this._t("AI Core schlafen legen?", "Put AI Core to sleep?"),
        this._t("Archiviert offene Nachrichten und fährt den AI-Core-Host herunter.", "Archives pending messages and puts the AI Core host to sleep."),
        this._t("Schlafen legen", "Sleep"),
        true
      );
      if (!ok) return;
      await this._ws("ai_plugin/core/sleep");
      this._toast(this._t("Sleep-Sequenz gestartet.", "Sleep sequence triggered."));
      await this._loadCoreStatus();
      this._renderHeaderStatus();
      this._renderMain();
    } else if (act === "core-save-cfg") {
      const r = this.shadowRoot;
      const patch = {
        model: r.getElementById("cc-model")?.value,
        keep_alive: r.getElementById("cc-keepalive")?.value,
        temperature: parseFloat(r.getElementById("cc-temp")?.value),
        num_ctx: parseInt(r.getElementById("cc-ctx")?.value, 10),
        max_tokens: parseInt(r.getElementById("cc-maxtok")?.value, 10),
        recent_history_limit: parseInt(r.getElementById("cc-hist")?.value, 10),
        archive_idle_minutes: parseInt(r.getElementById("cc-idle")?.value, 10),
      };
      const res = await this._ws("ai_plugin/core/config/save", { patch });
      this._coreRestartFields = res?.restart_required || [];
      this._toast(this._t("AI Core Config gespeichert.", "AI Core config saved."));
      await this._loadCoreDetails();
    } else if (act === "core-save-prompts") {
      const r = this.shadowRoot;
      await this._ws("ai_plugin/core/config/save", {
        patch: {
          system_prompt: r.getElementById("cc-sys-prompt")?.value ?? "",
          diary_prompt: r.getElementById("cc-diary-prompt")?.value ?? "",
        },
      });
      this._toast(this._t("Prompts gespeichert.", "Prompts saved."));
      await this._loadCoreDetails();
    } else if (act === "core-save-sec") {
      const r = this.shadowRoot;
      await this._ws("ai_plugin/core/config/save", {
        patch: {
          sleep_mode: r.getElementById("cc-sleep-mode")?.value,
          auto_sleep_minutes: parseInt(r.getElementById("cc-sleep-min")?.value, 10) || 0,
        },
      });
      this._toast(this._t("Sicherheit gespeichert.", "Security settings saved."));
    } else if (act === "core-rotate-key") {
      const ok = await this._confirm(
        this._t("Admin-API-Key rotieren?", "Rotate Admin API Key?"),
        this._t("Erzeugt einen neuen Admin-API-Key in AI Core und aktualisiert ihn automatisch im AI Plugin.", "Generates a new Admin API Key in AI Core and updates AI Plugin automatically."),
        this._t("Key rotieren", "Rotate key"),
        true
      );
      if (!ok) return;
      const res = await this._ws("ai_plugin/core/rotate_key");
      this._rotatedKey = res?.api_key || null;
      this._toast(this._t("Admin-API-Key rotiert.", "Admin API Key rotated."));
      this._renderMain();
    } else if (act === "core-save-secret") {
      const k = el.dataset.key;
      const inp = this.shadowRoot.querySelector(`[data-secret-key="${CSS.escape(k)}"]`);
      const val = inp?.value || "";
      if (!val) return;
      await this._ws("ai_plugin/core/secrets/save", { secrets: { [k]: val } });
      if (inp) inp.value = "";
      this._toast(`${k} ${this._t("gespeichert.", "saved.")}`);
      await this._loadCoreDetails();
    } else if (act === "core-test") {
      const msg = this.shadowRoot.getElementById("cc-test-msg")?.value || "Hallo";
      this._coreTestResult = await this._ws("ai_plugin/core/test", { message: msg });
      this._renderMain();
    } else if (act === "core-manifest") {
      this._coreManifest = await this._ws("ai_plugin/core/manifest");
      this._renderMain();
    } else if (act === "core-restart") {
      const ok = await this._confirm(
        this._t("AI Core neu starten?", "Restart AI Core?"),
        this._t("Startet den AI-Core-Dienst neu.", "Restarts the AI Core service."),
        this._t("Neu starten", "Restart"),
        true
      );
      if (!ok) return;
      await this._ws("ai_plugin/core/restart");
      this._toast(this._t("Neustart ausgelöst.", "Restart triggered."));
    } else if (act === "mem-sub") {
      this._memSub = el.dataset.sub;
      await this._loadTabData();
    } else if (act === "cmem-refresh") {
      await this._loadCoreMemory(false);
    } else if (act === "cmem-del-buf") {
      await this._ws("ai_plugin/core/memory/buffer/delete", { id: Number(el.dataset.id) || el.dataset.id });
      await this._loadCoreMemory(true);
    } else if (act === "cmem-del-diary") {
      await this._ws("ai_plugin/core/memory/diary/delete", { id: el.dataset.id });
      await this._loadCoreMemory(true);
    } else if (act === "cmem-del-graph") {
      await this._ws("ai_plugin/core/memory/graph/delete", {
        subject: el.dataset.s,
        predicate: el.dataset.p,
        object: el.dataset.o,
      });
      await this._loadCoreMemory(true);
    } else if (act === "mem-forget") {
      await this._ws("ai_plugin/memory/forget", { owner: el.dataset.owner, fact_id: el.dataset.id });
      this._memory = await this._ws("ai_plugin/memory");
      this._renderMain();
    } else if (act === "mem-add") {
      const owner = this.shadowRoot.getElementById("mem-owner")?.value.trim() || "shared";
      const text = this.shadowRoot.getElementById("mem-text")?.value.trim();
      if (!text) return;
      await this._ws("ai_plugin/memory/edit", { owner, text });
      this._memory = await this._ws("ai_plugin/memory");
      this._renderMain();
    } else if (act === "voice-clear") {
      await this._ws("ai_plugin/voice/clear", { person: el.dataset.person });
      this._voice = await this._ws("ai_plugin/voice");
      this._renderMain();
    } else if (act === "mcp-add") {
      this._mcpEdit = [...(this._mcpEdit || []), { name: "new-mcp", transport: "stdio", command: "", args: [], enabled: true }];
      this._renderMain();
    } else if (act === "mcp-preset") {
      const res = await this._ws("ai_plugin/mcp/preset", { preset: el.dataset.preset });
      if (res?.server) {
        this._mcpEdit = [...(this._mcpEdit || []), res.server];
        this._renderMain();
      }
    } else if (act === "mcp-del") {
      this._mcpEdit.splice(Number(el.dataset.i), 1);
      this._renderMain();
    }
  }

  async _onInput(e, isChange) {
    const el = e.target;
    if (!el) return;

    if (el.dataset?.act === "entry" && isChange) {
      this._entryId = el.value;
      this._edits = {};
      this._errors = {};
      this._mcpEdit = null;
      await this._loadAll();
      return;
    }

    if (el.id === "ag-mem-toggle" && isChange) {
      this._agentMemory = Boolean(el.checked);
      if (this._agentChat?.id) {
        try {
          const r = await this._ws("ai_plugin/agent/update", {
            chat_id: this._agentChat.id,
            memory: this._agentMemory,
          });
          if (r?.chat) {
            this._upsertAgentSummary(r.chat);
            this._renderAgentSidebarOnly();
          }
        } catch (err) {
          this._toast(err.message || String(err), true);
        }
      }
      this._renderMain();
      return;
    }

    if (el.id === "ag-input") {
      this._agentDraft = el.value;
      el.style.height = "auto";
      el.style.height = `${Math.min(210, el.scrollHeight)}px`;
      return;
    }

    if (el.id === "ag-file" && isChange) {
      if (el.files?.length) await this._handleUploadFiles(el.files);
      el.value = "";
      return;
    }

    if (el.id === "clog-q" || el.id === "clog-lvl") {
      if (el.id === "clog-q") this._logFilter = el.value;
      if (el.id === "clog-lvl") this._logLevel = el.value;
      this._renderCoreLogsOnly();
      return;
    }

    if (el.id === "cmem-q" || el.id === "cmem-arch") {
      if (el.id === "cmem-q") this._coreMemSearch = el.value;
      if (el.id === "cmem-arch") this._coreBufFilter = el.value;
      await this._loadCoreMemory(true);
      return;
    }

    if (el.dataset?.mcp != null) {
      const idx = Number(el.dataset.mcp);
      const k = el.dataset.k;
      const srv = this._mcpEdit?.[idx];
      if (!srv) return;
      if (el.type === "checkbox") srv[k] = el.checked;
      else if (k === "args") srv.args = parseList(el.value);
      else srv[k] = el.value;
      if (k === "transport" && isChange) this._renderMain();
      else {
        this._renderNav();
        this._renderSaveBar();
      }
      return;
    }

    if (el.dataset?.sec && el.dataset?.key) {
      const sec = el.dataset.sec;
      const key = el.dataset.key;
      let val;
      if (el.type === "checkbox") val = el.checked;
      else if (el.dataset.num) val = el.value === "" ? "" : Number(el.value);
      else val = el.value;
      this._setEdit(sec, key, val);
    }
  }

  _onKeyDown(e) {
    const el = e.target;
    if (!el) return;
    if (el.id === "ag-input" && e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      this._sendAgentMessage();
    } else if (el.id === "rename-input") {
      if (e.key === "Enter") {
        e.preventDefault();
        this._submitRenameModal();
      } else if (e.key === "Escape") {
        this._closeRenameModal();
      }
    } else if (el.id === "ag-set-max-chats" || el.id === "ag-set-max-messages") {
      if (e.key === "Enter") {
        e.preventDefault();
        this._submitAgentSettingsModal();
      } else if (e.key === "Escape") {
        this._closeAgentSettingsModal();
      }
    }
  }

  _onPaste(e) {
    if (!this._agentMode) return;
    const items = e.clipboardData?.items;
    if (!items) return;
    const imgs = [];
    for (const item of items) {
      if (item.kind === "file" && item.type.startsWith("image/")) {
        const f = item.getAsFile();
        if (f) imgs.push(f);
      }
    }
    if (imgs.length) {
      e.preventDefault();
      this._handleUploadFiles(imgs);
    }
  }

  async _saveAll() {
    if (this._busy) return;
    this._busy = true;
    this._errors = {};
    this._renderSaveBar();
    try {
      for (const [sec, patch] of Object.entries(this._edits)) {
        if (!Object.keys(patch).length) continue;
        const res = await this._ws("ai_plugin/save", {
          section: sec,
          values: patch,
          language: this._hass.language,
        });
        if (res?.errors && Object.keys(res.errors).length) {
          this._errors[sec] = res.errors;
          this._toast(this._t("Bitte Eingaben prüfen.", "Please check highlighted fields."), true);
          this._busy = false;
          this._render();
          return;
        }
        delete this._edits[sec];
      }
      if (this._mcpDirty()) {
        await this._ws("ai_plugin/mcp/save", { servers: this._mcpEdit });
        this._mcp = await this._ws("ai_plugin/mcp");
        this._mcpEdit = JSON.parse(JSON.stringify(this._mcp.servers));
      }
      this._toast(this._t("Gespeichert.", "Saved."));
      await this._loadAll();
    } catch (err) {
      this._toast(err.message || String(err), true);
    } finally {
      this._busy = false;
      this._render();
    }
  }

  _toast(text, bad = false) {
    const slot = this.shadowRoot?.getElementById("toast");
    if (!slot) return;
    clearTimeout(this._toastTimer);
    slot.innerHTML = `<div class="toast ${bad ? "bad" : ""}">${esc(text)}</div>`;
    this._toastTimer = setTimeout(() => {
      if (slot) slot.innerHTML = "";
    }, 3800);
  }
}

customElements.define("ai-studio-panel", AIStudioPanel);