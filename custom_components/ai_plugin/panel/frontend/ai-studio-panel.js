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
:host([theme="home_assistant"]) button.pill.agent-btn:hover:not(.on) {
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
    this._codeBlocks = [];
    this._renameChatId = null;
    this._agentSettings = { max_chats: 40, max_messages: 120 };
    this._agentTotalChats = 0;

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
      "ai_plugin/agent/list",
      "ai_plugin/agent/get",
      "ai_plugin/agent/create",
      "ai_plugin/agent/update",
      "ai_plugin/agent/delete",
      "ai_plugin/agent/settings/get",
      "ai_plugin/agent/settings/save",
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
    try {
      const r = await this._ws("ai_plugin/agent/settings/get");
      if (r?.settings) this._agentSettings = r.settings;
      if (typeof r?.total_chats === "number") this._agentTotalChats = r.total_chats;
    } catch (err) {
      this._toast(err.message || String(err), true);
      return;
    }
    const maxChats = this._agentSettings?.max_chats ?? 40;
    const maxMsgs = this._agentSettings?.max_messages ?? 120;
    const box = this.shadowRoot.getElementById("modal-slot");
    box.innerHTML = `
      <div class="overlay">
        <div class="modal">
          <h3>${this._t("Chat-Speicher & Verlauf", "Chat Storage & History")}</h3>
          <div class="small">${this._t(
            `Aktuell gespeicherte Chats in Home Assistant: ${this._agentTotalChats}`,
            `Currently stored chats in Home Assistant: ${this._agentTotalChats}`
          )}</div>
          <div class="fg">
            <label>${this._t("Maximale Chats (1 – 500)", "Maximum saved chats (1 – 500)")}</label>
            <input id="ag-set-max-chats" type="number" min="1" max="500" value="${esc(maxChats)}">
          </div>
          <div class="fg">
            <label>${this._t("Max. Nachrichten pro Chat (10 – 1000)", "Max messages per chat (10 – 1000)")}</label>
            <input id="ag-set-max-messages" type="number" min="10" max="1000" value="${esc(maxMsgs)}">
          </div>
          <div id="ag-set-warn"></div>
          <div class="row" style="justify-content:flex-end;">
            <button type="button" class="btn ghost sm" data-act="ag-settings-cancel">${this._t("Abbrechen", "Cancel")}</button>
            <button type="button" class="btn sm" data-act="ag-settings-save">${this._t("Speichern", "Save")}</button>
          </div>
        </div>
      </div>`;
    this._updateAgentSettingsWarning();
    requestAnimationFrame(() => {
      this.shadowRoot.getElementById("ag-set-max-chats")?.focus();
    });
  }

  _updateAgentSettingsWarning() {
    const warn = this.shadowRoot?.getElementById("ag-set-warn");
    const inp = this.shadowRoot?.getElementById("ag-set-max-chats");
    if (!warn || !inp) return;
    const val = parseInt(inp.value, 10);
    if (!Number.isNaN(val) && val >= 1 && this._agentTotalChats > val) {
      const diff = this._agentTotalChats - val;
      warn.innerHTML = `<div class="notice amber">${this._t(
        `Hinweis: Die ${diff} ältesten Chats werden beim Speichern automatisch entfernt.`,
        `Note: The ${diff} oldest chats will be removed upon saving.`
      )}</div>`;
    } else {
      warn.innerHTML = "";
    }
  }

  _closeAgentSettingsModal() {
    const box = this.shadowRoot.getElementById("modal-slot");
    if (box) box.innerHTML = "";
  }

  async _submitAgentSettingsModal() {
    const maxChats = parseInt(this.shadowRoot.getElementById("ag-set-max-chats")?.value || "", 10);
    const maxMessages = parseInt(this.shadowRoot.getElementById("ag-set-max-messages")?.value || "", 10);
    if (Number.isNaN(maxChats) || maxChats < 1 || maxChats > 500 || Number.isNaN(maxMessages) || maxMessages < 10 || maxMessages > 1000) {
      this._toast(this._t("Bitte gültige Werte eingeben.", "Please enter valid limits."), true);
      return;
    }
    this._closeAgentSettingsModal();
    try {
      const r = await this._ws("ai_plugin/agent/settings/save", {
        max_chats: maxChats,
        max_messages: maxMessages,
      });
      if (r?.settings) this._agentSettings = r.settings;
      if (typeof r?.total_chats === "number") this._agentTotalChats = r.total_chats;
      await this._loadAgentList(false);
      if (this._agentChat && !this._agentChats.some((c) => c.id === this._agentChat.id)) {
        this._agentChat = null;
        if (this._agentChats.length) {
          await this._selectAgentChat(this._agentChats[0].id);
          return;
        }
        this._renderMain();
      }
      this._toast(this._t("Speicher-Limits aktualisiert.", "Storage limits updated."));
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
      if (r.settings) this._agentSettings = r.settings;
      if (typeof r.total_chats === "number") this._agentTotalChats = r.total_chats;
      else this._agentTotalChats = this._agentChats.length;
      this._agentLoaded = true;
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
      this._agentTotalChats = this._agentChats.length;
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
        this._agentTotalChats = this._agentChats.length;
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
            <button type="button" class="btn ghost sm" data-act="ag-settings" title="${this._t("Chat-Speicher & Limits", "Chat storage & limits")}" style="padding:5px 8px;">${icon("M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-2 2 2 2 0 01-2-2v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83 0 2 2 0 010-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 01-2-2 2 2 0 012-2h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 010-2.83 2 2 0 012.83 0l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 012-2 2 2 0 012 2v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 0 2 2 0 010 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 012 2 2 2 0 01-2 2h-.09a1.65 1.65 0 00-1.51 1z", 14)}</button>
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

  // ── VIEW 2: AI CORE ────────────────────────────────────────────────────

  _viewAICore() {
    const connCard = this._sectionCard("ai_core", {
      title: this._t("AI Core Endpunkt-Verbindung (Home Assistant -> Backend)", "AI Core Endpoint Connection (Home Assistant -> Backend)"),
      sub: this._t(
        "Frei wählbarer Endpunkt für AI Core oder kompatible Server. Der Admin-API-Key bleibt ausschließlich serverseitig in Home Assistant.",
        "Configurable endpoint for AI Core or compatible backends. The Admin API Key stays strictly server-side in Home Assistant."
      ),
      wide: true,
      after: `
        <div class="row wrap" style="margin-top:12px;">
          <button class="btn ghost sm" data-act="core-test">${this._t("Verbindung testen", "Test connection")}</button>
          ${this._coreStatus?.wol_mac ? `<button class="btn mag sm" data-act="core-wol">${this._t("Wake-on-LAN senden", "Send Wake-on-LAN")}</button>` : ""}
          ${this._coreTestResult ? `<span class="chip ${this._coreTestResult.ok ? "g" : "r"}">${esc(this._coreTestResult.msg)}</span>` : ""}
        </div>`,
    });

    if (!this._coreEnabled()) {
      return `<div class="cols">${connCard}
        <div class="card wide">
          <h2>${this._t("AI Core ist deaktiviert", "AI Core is disabled")}</h2>
          <div class="sub">${this._t(
            "Aktiviere oben „AI Core Verbindung aktivieren“, trage URL, Admin-API-Präfix (Standard /api/admin/v1) und deinen ADMIN_API_KEY ein und klicke unten auf Speichern.",
            "Enable 'Enable AI Core connection' above, enter your URL, Admin API prefix (default /api/admin/v1) and ADMIN_API_KEY, then click Save below."
          )}</div>
        </div>
      </div>`;
    }

    if (!this._coreStatus?.online) {
      return `<div class="cols">${connCard}
        <div class="card wide">
          <h2>${this._t("AI Core aktuell offline", "AI Core currently offline")}</h2>
          <div class="notice amber">${esc(this._coreStatus?.error || this._t("Server nicht erreichbar.", "Server unreachable."))}</div>
        </div>
      </div>`;
    }

    const subnav = `
      <div class="subtabs">
        <button class="subtab ${this._coreSub === "config" ? "on" : ""}" data-coresub="config">${this._t("Konfiguration", "Configuration")}</button>
        <button class="subtab ${this._coreSub === "prompt" ? "on" : ""}" data-coresub="prompt">${this._t("Archivar-Prompt", "Archiver Prompt")}</button>
        <button class="subtab ${this._coreSub === "security" ? "on" : ""}" data-coresub="security">${this._t("Secrets & API-Schutz", "Secrets & Security")}</button>
        <button class="subtab ${this._coreSub === "logs" ? "on" : ""}" data-coresub="logs">${this._t("Live-Logs", "Live Logs")}</button>
      </div>`;

    let body = `<div class="loading">${this._t("Lade AI Core Daten…", "Loading AI Core data…")}</div>`;
    if (this._coreSub === "config") body = this._viewAICoreConfig();
    else if (this._coreSub === "prompt") body = this._viewAICorePrompt();
    else if (this._coreSub === "security") body = this._viewAICoreSecurity();
    else if (this._coreSub === "logs") body = this._viewAICoreLogs();

    return `<div class="cols">${connCard}</div>${subnav}${body}`;
  }

  _viewAICoreConfig() {
    const c = this._coreConfig;
    if (!c) return `<div class="loading">${this._t("Lade Konfiguration…", "Loading configuration…")}</div>`;
    const loadedSet = new Set(
      (this._coreStatus?.data?.ollama?.loaded_models || []).map((m) => m.name)
    );
    const modelList = (this._coreModels || []).filter(
      (m) => m?.name && !m.name.toLowerCase().includes("embed")
    );
    if (c.model_name && !modelList.some((m) => m.name === c.model_name)) {
      modelList.unshift({ name: c.model_name });
    }
    const modelOpts = modelList
      .map((m) => {
        const meta = [
          m.parameter_size,
          m.quantization,
          m.size_bytes > 0 ? fmtBytes(m.size_bytes) : "",
          loadedSet.has(m.name) ? "VRAM" : "",
        ].filter(Boolean);
        const label = meta.length ? `${m.name} (${meta.join(" · ")})` : m.name;
        return `<option value="${esc(m.name)}" ${m.name === c.model_name ? "selected" : ""}>${esc(label)}</option>`;
      })
      .join("");

    return `
      ${this._coreRestartFields.length ? `<div class="notice amber">${this._t("Gespeichert! Diese Felder werden erst nach Neustart des AI Core aktiv:", "Saved! These fields require an AI Core restart:")} <b>${esc(this._coreRestartFields.join(", "))}</b></div>` : ""}
      <div class="cols" id="core-cfg-form">
        <div class="card">
          <h2>${this._t("Ollama & Modelle", "Ollama & Models")}</h2>
          <div class="form-grid">
            <div class="fg full"><label>Ollama API URL</label><input id="cc-ollama_url" class="mono" value="${esc(c.ollama_url)}"></div>
            <div class="fg full">
              <label><span>${this._t("Hauptmodell (Live-Wechsel)", "Primary model (live switch)")}</span></label>
              <div class="row">
                <select id="cc-model_name" class="mono">${modelOpts}</select>
                <button type="button" class="btn ghost sm" data-act="core-models-refresh" title="${this._t("Ollama-Modelle neu einlesen", "Refresh Ollama models")}">↻</button>
              </div>
            </div>
            <div class="fg full">
              <label>
                <span>${this._t("Embedding-Modell", "Embedding model")}</span>
                <span style="color:var(--amber); font-weight:400;"><input id="cc-unlock-embed" type="checkbox" style="width:auto; margin-right:4px;">${this._t("Entsperren", "Unlock")}</span>
              </label>
              <input id="cc-embed_model" class="mono" value="${esc(c.embed_model)}" disabled>
            </div>
            <div class="fg full">
              <div class="trow">
                <div><div class="tt">${this._t("VRAM-Warmup beim Start", "VRAM warmup on start")}</div><div class="td">${this._t("Lädt das Hauptmodell beim Start direkt in die GPU", "Pre-loads the primary model into GPU VRAM at startup")}</div></div>
                <label class="switch"><input id="cc-warmup_on_start" type="checkbox" ${c.warmup_on_start ? "checked" : ""}><i></i></label>
              </div>
            </div>
          </div>
        </div>

        <div class="card">
          <h2>${this._t("TTS-Proxy & HA-Bridge", "TTS Proxy & HA Bridge")}</h2>
          <div class="form-grid">
            <div class="fg full">
              <div class="trow">
                <div><div class="tt">${this._t("TTS-Proxy aktiv", "TTS proxy enabled")}</div><div class="td">${this._t("Leitet /v1/audio/speech an den lokalen TTS-Server weiter", "Forwards /v1/audio/speech to the local TTS server")}</div></div>
                <label class="switch mag"><input id="cc-qwen_tts_enabled" type="checkbox" ${c.qwen_tts_enabled ? "checked" : ""}><i></i></label>
              </div>
            </div>
            <div class="fg full"><label>${this._t("TTS Ziel-URL", "TTS target URL")}</label><input id="cc-qwen_real_url" class="mono" value="${esc(c.qwen_real_url)}"></div>
            <div class="fg full">
              <div class="trow">
                <div><div class="tt">${this._t("Home Assistant Sensor-Bridge", "Home Assistant sensor bridge")}</div><div class="td">${this._t("Sendet Status, Memory & Inferenzzeiten an HA", "Pushes status, memory stats & inference times to HA")}</div></div>
                <label class="switch"><input id="cc-ha_enabled" type="checkbox" ${c.ha_enabled ? "checked" : ""}><i></i></label>
              </div>
            </div>
            <div class="fg full"><label>Home Assistant URL</label><input id="cc-ha_url" class="mono" value="${esc(c.ha_url)}"></div>
          </div>
        </div>

        <div class="card">
          <h2>${this._t("Gedächtnis & Hybrid-Suche", "Memory & Hybrid Search")}</h2>
          <div class="form-grid">
            <div class="fg"><label>${this._t("Halbwertszeit (Tage)", "Half-life (days)")}</label><input id="cc-half_life_days" type="number" step="0.5" value="${esc(c.half_life_days)}"></div>
            <div class="fg"><label>${this._t("Top Tagebuch-Treffer", "Top diary hits")}</label><input id="cc-top_diary_hits" type="number" value="${esc(c.top_diary_hits)}"></div>
            <div class="fg"><label>${this._t("Vektor-Gewichtung (0–1)", "Vector weight (0–1)")}</label><input id="cc-vector_weight" type="number" step="0.05" value="${esc(c.vector_weight)}"></div>
            <div class="fg"><label>${this._t("BM25-Gewichtung (0–1)", "BM25 weight (0–1)")}</label><input id="cc-bm25_weight" type="number" step="0.05" value="${esc(c.bm25_weight)}"></div>
            <div class="fg"><label>${this._t("Vektor-Pool Größe", "Vector pool size")}</label><input id="cc-vector_pool_size" type="number" value="${esc(c.vector_pool_size)}"></div>
            <div class="fg"><label>${this._t("Kurzzeit-Kontext (Msgs)", "Short-term context (msgs)")}</label><input id="cc-recent_history_limit" type="number" value="${esc(c.recent_history_limit)}"></div>
            <div class="fg"><label>${this._t("Graph max. pro Wort", "Graph max per word")}</label><input id="cc-graph_max_per_word" type="number" value="${esc(c.graph_max_per_word)}"></div>
            <div class="fg"><label>${this._t("Graph max. gesamt", "Graph max total")}</label><input id="cc-graph_max_total" type="number" value="${esc(c.graph_max_total)}"></div>
            <div class="fg"><label>${this._t("HA Buffer-Limit", "HA buffer limit")}</label><input id="cc-ha_buffer_limit" type="number" value="${esc(c.ha_buffer_limit)}"></div>
            <div class="fg"><label>${this._t("SQLite Archiv-Limit", "SQLite archive limit")}</label><input id="cc-archive_retention_limit" type="number" value="${esc(c.archive_retention_limit)}"></div>
          </div>
        </div>

        <div class="card">
          <h2>${this._t("Nachtwächter, Sprecher & Power", "Archiver, Speakers & Power")}</h2>
          <div class="form-grid">
            <div class="fg"><label>${this._t("Tagebuch nach Inaktivität (s)", "Archive after idle (s)")}</label><input id="cc-idle_archive_seconds" type="number" value="${esc(c.idle_archive_seconds)}"></div>
            <div class="fg"><label>${this._t("Prüfintervall (s)", "Check interval (s)")}</label><input id="cc-idle_check_interval" type="number" value="${esc(c.idle_check_interval)}"></div>
            <div class="fg"><label>${this._t("Archivar LLM-Timeout (s)", "Archiver LLM timeout (s)")}</label><input id="cc-archiver_timeout_seconds" type="number" value="${esc(c.archiver_timeout_seconds)}"></div>
            <div class="fg">
              <label>${this._t("Sleep-Modus", "Sleep mode")}</label>
              <select id="cc-sleep_mode">
                <option value="shutdown" ${c.sleep_mode === "shutdown" ? "selected" : ""}>shutdown (${this._t("Herunterfahren", "Power off")})</option>
                <option value="hibernate" ${c.sleep_mode === "hibernate" ? "selected" : ""}>hibernate (${this._t("Ruhezustand", "Hibernate")})</option>
                <option value="suspend" ${c.sleep_mode === "suspend" ? "selected" : ""}>suspend (${this._t("Standby Session 0", "Standby")})</option>
              </select>
            </div>
            <div class="fg"><label>${this._t("Hauptsprecher (Admin)", "Primary speaker (Admin)")}</label><input id="cc-primary_speaker" value="${esc(c.primary_speaker)}"></div>
            <div class="fg"><label>${this._t("Gast-Sprecher", "Guest speaker")}</label><input id="cc-guest_speaker" value="${esc(c.guest_speaker)}"></div>
            <div class="fg full"><label>${this._t("Flüchtige Präfixe (je Zeile / Komma)", "Ephemeral prefixes (per line / comma)")}</label><textarea id="cc-ephemeral_prefixes" style="min-height:54px;">${esc((c.ephemeral_prefixes || []).join("\n"))}</textarea></div>
          </div>
        </div>

        <div class="card wide">
          <h2>${this._t("Server & Datenbank-Pfade (Neustart erforderlich)", "Server & Database Paths (restart required)")}</h2>
          <div class="form-grid">
            <div class="fg"><label>Bind-Host</label><input id="cc-server_host" class="mono" value="${esc(c.server_host)}"></div>
            <div class="fg"><label>${this._t("Server-Port", "Server port")}</label><input id="cc-server_port" type="number" value="${esc(c.server_port)}"></div>
            <div class="fg"><label>${this._t("ChromaDB Pfad", "ChromaDB path")}</label><input id="cc-chroma_path" class="mono" value="${esc(c.chroma_path)}"></div>
            <div class="fg"><label>ChromaDB Collection</label><input id="cc-chroma_collection" class="mono" value="${esc(c.chroma_collection)}"></div>
            <div class="fg"><label>${this._t("KùzuDB Pfad", "KùzuDB path")}</label><input id="cc-kuzu_path" class="mono" value="${esc(c.kuzu_path)}"></div>
            <div class="fg"><label>${this._t("SQLite Buffer-Datei", "SQLite buffer file")}</label><input id="cc-db_name" class="mono" value="${esc(c.db_name)}"></div>
          </div>
          <div class="row" style="justify-content:flex-end; margin-top:14px;">
            <button class="btn" data-act="core-cfg-save">${this._t("AI Core Konfiguration live speichern", "Save AI Core configuration live")}</button>
          </div>
        </div>
      </div>`;
  }

  _viewAICorePrompt() {
    const c = this._coreConfig;
    if (!c) return `<div class="loading">${this._t("Lade Archivar-Prompt…", "Loading archiver prompt…")}</div>`;
    return `<div class="card">
      <h2>${this._t("Archivar-Prompt (Tagebuch & Fakten-Extraktion)", "Archiver Prompt (Diary & Fact Extraction)")}</h2>
      <div class="sub">${this._t(
        "Klicke auf einen Platzhalter zum Einfügen. Änderungen greifen sofort für den nächsten Archivar-Lauf.",
        "Click any placeholder to insert it. Changes apply immediately on the next archiver run."
      )}</div>
      <div class="chips" id="cc-prompt-chips" style="margin-bottom:10px;">${this._promptChipsHtml(c.archiver_prompt || "")}</div>
      <textarea id="cc-archiver_prompt" style="min-height:420px;">${esc(c.archiver_prompt || "")}</textarea>
      <div class="row wrap" style="justify-content:flex-end; margin-top:12px;">
        <button class="btn danger sm" data-act="core-prompt-reset">${this._t("Auf Standard zurücksetzen", "Reset to default")}</button>
        <button class="btn" data-act="core-prompt-save">${this._t("Prompt speichern", "Save prompt")}</button>
      </div>
    </div>`;
  }

  _promptChipsHtml(text) {
    return PROMPT_PLACEHOLDERS.map((ph) => {
      const ok = text.includes(ph);
      return `<button type="button" class="chip ${ok ? "g" : "r"}" data-act="insert-ph" data-ph="${ph}">${ph} ${ok ? "✓" : "!"}</button>`;
    }).join("");
  }

  _viewAICoreSecurity() {
    const c = this._coreConfig;
    const sec = this._coreSecrets || {};
    if (!c) return `<div class="loading">${this._t("Lade Sicherheitseinstellungen…", "Loading security settings…")}</div>`;
    const ha = sec.HA_TOKEN || {};
    const adm = sec.ADMIN_API_KEY || {};

    return `
      <div class="cols-3">
        <div class="card">
          <h2>${this._t("Endpunkt-Schutz", "Endpoint Protection")}</h2>
          <div class="sub">${this._t("Bearer-Schutz direkt auf AI Core umschalten.", "Toggle Bearer authentication per endpoint on AI Core.")}</div>
          <div class="list">
            ${[
              ["protect_sleep", "POST /sleep", this._t("Herunterfahren / Standby absichern", "Protect shutdown / standby")],
              ["protect_wake", "POST /wake", this._t("Aufwach-Signal absichern", "Protect wake signal")],
              ["protect_chat", "POST /v1/chat/completions", this._t("Schützt auch /api/chat", "Also protects /api/chat")],
              ["protect_tts", "POST /v1/audio/speech", this._t("TTS Proxy & /v1/voices", "TTS proxy & /v1/voices")],
              ["protect_models", "GET /v1/models & /api/tags", this._t("Modell-Discovery absichern", "Protect model discovery")],
            ]
              .map(
                ([k, t, d]) => `
              <div class="trow">
                <div><div class="tt mono">${t}</div><div class="td">${d}</div></div>
                <label class="switch mag"><input id="cs-${k}" type="checkbox" ${c[k] ? "checked" : ""}><i></i></label>
              </div>`
              )
              .join("")}
          </div>
        </div>

        <div class="card">
          <h2>Secrets Manager (AI Core)</h2>
          <div class="sub">${this._t(
            "Write-Only in .secrets.env. Bei Key-Rotation synchronisiert Home Assistant den neuen Key automatisch.",
            "Write-only in .secrets.env. Rotating the key automatically syncs it back into Home Assistant."
          )}</div>
          <div class="fg" style="margin-bottom:12px;">
            <label><span>HA_TOKEN</span><span class="mono" style="color:${ha.configured ? "var(--lime)" : "var(--amber)"}">${esc(ha.configured ? ha.masked : this._t("nicht gesetzt", "not set"))}</span></label>
            <div class="row">
              <input id="cs-ha-token" type="password" placeholder="${this._t("Neuen HA-Token setzen…", "Set new HA token…")}">
              <button class="btn sm" data-act="core-secret-set" data-key="HA_TOKEN">${this._t("Setzen", "Set")}</button>
            </div>
          </div>
          <div class="fg" style="margin-bottom:12px;">
            <label><span>ADMIN_API_KEY</span><span class="mono" style="color:var(--cyan)">${esc(adm.configured ? adm.masked : this._t("nicht gesetzt", "not set"))}</span></label>
            <div class="row">
              <input id="cs-admin-key" type="password" placeholder="${this._t("Eigenen Key (min. 16 Zeichen)…", "Custom key (min. 16 chars)…")}">
              <button class="btn ghost sm" data-act="core-secret-set" data-key="ADMIN_API_KEY">${this._t("Setzen", "Set")}</button>
            </div>
          </div>
          <button class="btn mag" style="width:100%;" data-act="core-secret-rotate">${this._t("ADMIN_API_KEY rotieren (Auto-Sync)", "Rotate ADMIN_API_KEY (Auto-Sync)")}</button>
          ${this._rotatedKey ? `<div class="notice cyan" style="margin-top:10px;"><b>${this._t("Neuer Key (automatisch in HA gespeichert):", "New key (auto-synced to HA):")}</b><br><code class="mono" style="word-break:break-all;">${esc(this._rotatedKey)}</code></div>` : ""}
        </div>

        <div class="card">
          <h2>${this._t("Netzwerk, IP-Whitelist & CORS", "Network, IP Whitelist & CORS")}</h2>
          <div class="trow" style="margin-bottom:10px;">
            <div><div class="tt">${this._t("IP-Whitelist aktiv", "IP whitelist enabled")}</div><div class="td">${this._t("Blockiert fremde IPs auf AI Core", "Blocks unlisted IPs on AI Core")}</div></div>
            <label class="switch"><input id="cs-ip_whitelist_enabled" type="checkbox" ${c.ip_whitelist_enabled ? "checked" : ""}><i></i></label>
          </div>
          <div class="fg" style="margin-bottom:8px;"><label>${this._t("Erlaubte IPs / Netze", "Allowed IPs / CIDRs")}</label><textarea id="cs-ip_whitelist" style="min-height:54px;">${esc((c.ip_whitelist || []).join("\n"))}</textarea></div>
          <div class="fg" style="margin-bottom:8px;"><label>${this._t("Vertraute Proxys", "Trusted proxies")}</label><textarea id="cs-trusted_proxies" style="min-height:48px;">${esc((c.trusted_proxies || []).join("\n"))}</textarea></div>
          <div class="fg" style="margin-bottom:12px;"><label>CORS Allowed Origins</label><textarea id="cs-allowed_origins" style="min-height:48px;">${esc((c.allowed_origins || []).join("\n"))}</textarea></div>
          <button class="btn" style="width:100%;" data-act="core-sec-save">${this._t("Sicherheit & Schutz speichern", "Save security settings")}</button>
        </div>
      </div>

      <div class="card">
        <div class="row wrap" style="justify-content:space-between; margin-bottom:8px;">
          <h2 style="margin:0; flex:1;">AI Core Manifest</h2>
          <button class="btn ghost sm" data-act="core-manifest">${this._t("Manifest abrufen", "Fetch manifest")}</button>
        </div>
        ${this._coreManifest ? `<pre class="manifest">${esc(JSON.stringify(this._coreManifest, null, 2))}</pre>` : `<div class="small">${this._t("Klicke auf „Manifest abrufen“, um die Capabilities deines AI-Core-Endpunkts anzuzeigen.", "Click 'Fetch manifest' to inspect your AI Core endpoint capabilities.")}</div>`}
      </div>`;
  }

  _viewAICoreLogs() {
    return `<div class="card">
      <div class="row wrap" style="justify-content:space-between; margin-bottom:10px;">
        <h2 style="margin:0; flex:1;">${this._t("AI Core Live-Protokoll", "AI Core Live Logs")}</h2>
        <select id="cc-log-level" style="width:auto;">
          <option value="ALL" ${this._logLevel === "ALL" ? "selected" : ""}>${this._t("Alle Level", "All levels")}</option>
          <option value="INFO" ${this._logLevel === "INFO" ? "selected" : ""}>INFO</option>
          <option value="WARN" ${this._logLevel === "WARN" ? "selected" : ""}>WARN</option>
          <option value="ERROR" ${this._logLevel === "ERROR" ? "selected" : ""}>ERROR</option>
        </select>
        <input id="cc-log-search" type="search" placeholder="${this._t("Logs filtern…", "Filter logs…")}" value="${esc(this._logFilter)}" style="width:200px;">
        <button class="btn ghost sm" data-act="core-logs-refresh">${this._t("Aktualisieren", "Refresh")}</button>
      </div>
      <div class="logbox" id="cc-log-box">${this._coreLogsHtml()}</div>
    </div>`;
  }

_coreLogsHtml() {
    const q = (this._logFilter || "").toLowerCase();
    const lvl = this._logLevel || "ALL";
    const rows = (this._coreLogs || []).filter((e) => {
      if (lvl !== "ALL" && String(e.level || "").toUpperCase() !== lvl) return false;
      if (q && !`${e.tag || ""} ${e.msg || ""} ${e.ts || ""}`.toLowerCase().includes(q)) return false;
      return true;
    });
    if (!rows.length) {
      return `<div class="empty">${this._t("Keine Log-Einträge vorhanden.", "No log entries available.")}</div>`;
    }
    return rows
      .map(
        (e) => `<div class="lline ${esc(String(e.level || "INFO").toUpperCase())}">
          <span class="ts">${esc(e.ts || "")}</span>
          <span class="tg">[${esc(e.tag || e.level || "LOG")}]</span>
          <span class="mg">${esc(e.msg || "")}</span>
        </div>`
      )
      .join("");
  }

  _renderCoreLogsOnly() {
    const box = this.shadowRoot?.getElementById("cc-log-box");
    if (!box) return;
    const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
    box.innerHTML = this._coreLogsHtml();
    if (atBottom) box.scrollTop = box.scrollHeight;
  }

  // ── VIEW 3: MODEL ──────────────────────────────────────────────────────

  _viewModel() {
    return `<div class="cols">
      ${this._sectionCard("provider")}
      ${this._sectionCard("llm_settings")}
    </div>`;
  }

  // ── VIEW 4: DIALOG ─────────────────────────────────────────────────────

  _viewDialog() {
    return `<div class="cols">
      ${this._sectionCard("vision_audio")}
      ${this._sectionCard("system_fallback")}
    </div>`;
  }

  // ── VIEW 5: VOICE ──────────────────────────────────────────────────────

  _viewVoice() {
    const v = this._voice;
    const people = v?.people || [];
    const devices = v?.devices || [];
    const personCards = people
      .map(
        (p) => `<div class="person">
          <div class="head">
            <div class="avatar ${p.enrolled ? "" : "off"}">${esc((p.name || "?")[0].toUpperCase())}</div>
            <div style="flex:1; min-width:0;">
              <div style="font-weight:700; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${esc(p.name)}</div>
              <div class="small">${p.enrolled ? `${p.samples || 1} ${this._t("Stimmproben", "voice samples")}` : this._t("Nicht eingelernt", "Not enrolled")}</div>
            </div>
            ${p.enrolled ? `<button class="x" data-act="voice-del" data-person="${esc(p.id || p.name)}" title="${this._t("Stimmprofil löschen", "Delete voice profile")}">×</button>` : ""}
          </div>
          ${devices.length
            ? `<div class="row">
                <select id="vp-dev-${esc(p.id || p.name)}">${devices.map((d) => `<option value="${esc(d.id || d)}">${esc(d.name || d)}</option>`).join("")}</select>
                <button class="btn ghost sm" data-act="voice-enroll" data-person="${esc(p.id || p.name)}">${this._t("Einlernen", "Enroll")}</button>
              </div>`
            : ""}
        </div>`
      )
      .join("");

    return `<div class="cols">
      ${this._sectionCard("voice")}
      <div class="card">
        <h2>${this._t("Stimmprofile", "Voice Profiles")}</h2>
        <div class="sub">${this._t(
          "Sprechererkennung für personalisierte Antworten und Sprecher-Zuordnung.",
          "Speaker recognition for personalized responses and speaker attribution."
        )}</div>
        ${v
          ? people.length
            ? `<div class="people">${personCards}</div>`
            : `<div class="empty">${this._t("Keine Personen im Stimmprofil hinterlegt.", "No voice profiles configured.")}</div>`
          : `<div class="loading">${this._t("Lade Stimmprofile…", "Loading voice profiles…")}</div>`}
      </div>
    </div>`;
  }

  // ── VIEW 6: MEMORY ─────────────────────────────────────────────────────

  _viewMemory() {
    const coreOn = this._coreEnabled();
    const subnav = `
      <div class="subtabs">
        ${coreOn ? `<button class="subtab ${this._memSub === "core_buffer" ? "on" : ""}" data-memsub="core_buffer">${this._t("AI Core Kurzzeit-Buffer", "AI Core Short-Term Buffer")}</button>` : ""}
        ${coreOn ? `<button class="subtab ${this._memSub === "core_diary" ? "on" : ""}" data-memsub="core_diary">${this._t("AI Core Tagebuch", "AI Core Diary")}</button>` : ""}
        ${coreOn ? `<button class="subtab ${this._memSub === "core_graph" ? "on" : ""}" data-memsub="core_graph">${this._t("AI Core Wissensgraph", "AI Core Knowledge Graph")}</button>` : ""}
        <button class="subtab ${this._memSub === "plugin" ? "on" : ""}" data-memsub="plugin">${this._t("Plugin-Gedächtnis & Einstellungen", "Plugin Memory & Settings")}</button>
      </div>`;

    if (this._memSub === "plugin" || !coreOn) {
      return `${subnav}${this._viewPluginMemory()}`;
    }

    const titles = {
      core_buffer: this._t("AI Core Kurzzeit-Buffer (SQLite)", "AI Core Short-Term Buffer (SQLite)"),
      core_diary: this._t("AI Core Langzeit-Tagebuch (ChromaDB / BM25)", "AI Core Long-Term Diary (ChromaDB / BM25)"),
      core_graph: this._t("AI Core Wissensgraph (KùzuDB)", "AI Core Knowledge Graph (KùzuDB)"),
    };

    return `${subnav}
      <div class="card">
        <div class="row wrap" style="justify-content:space-between; margin-bottom:10px;">
          <h2 style="margin:0; flex:1;">${titles[this._memSub] || "AI Core Memory"}</h2>
          ${this._memSub === "core_buffer"
            ? `<select id="cm-buf-filter" style="width:auto;">
                <option value="all" ${this._coreBufFilter === "all" ? "selected" : ""}>${this._t("Alle Nachrichten", "All messages")}</option>
                <option value="0" ${this._coreBufFilter === "0" ? "selected" : ""}>${this._t("Offen (unarchiviert)", "Pending (unarchived)")}</option>
                <option value="1" ${this._coreBufFilter === "1" ? "selected" : ""}>${this._t("Archiviert", "Archived")}</option>
              </select>`
            : ""}
          <input id="cm-search" type="search" placeholder="${this._t("Durchsuchen…", "Search…")}" value="${esc(this._coreMemSearch)}" style="width:220px;">
          <button class="btn ghost sm" data-act="core-mem-refresh">${this._t("Aktualisieren", "Refresh")}</button>
        </div>
        <div id="cm-list-slot">${this._coreMemListHtml()}</div>
      </div>`;
  }

  _coreMemListHtml() {
    const isDe = this._isDe();
    if (!this._coreStatus?.online) {
      return `<div class="notice amber">${this._t("AI Core ist aktuell offline.", "AI Core is currently offline.")}</div>`;
    }
    if (this._coreMemError) {
      return `<div class="notice red">${esc(this._coreMemError)}</div>`;
    }
    if (!this._coreMemData) {
      return `<div class="loading">${this._t("Lade Gedächtnisdaten…", "Loading memory data…")}</div>`;
    }
    const items = this._coreMemData.items || [];
    if (!items.length) {
      return `<div class="empty">${this._t("Keine Einträge gefunden.", "No entries found.")}</div>`;
    }

    if (this._memSub === "core_buffer") {
      return `<div class="list scroll-list">${items
        .map(
          (m) => `<div class="item">
            <div class="grow">
              <div class="t">
                <span class="chip v">${esc(m.speaker || m.role || "?")}</span>
                <span>${esc(dateTime(m.timestamp || m.created_at) || ago(m.timestamp || m.created_at, isDe))}</span>
                ${m.archived ? `<span class="chip g">${this._t("Archiviert", "Archived")}</span>` : `<span class="chip a">${this._t("Offen", "Pending")}</span>`}
              </div>
              <div class="msg">${esc(m.content || m.text || "")}</div>
            </div>
            ${m.id != null ? `<button class="x" data-act="core-buf-del" data-id="${esc(m.id)}" title="${this._t("Löschen", "Delete")}">×</button>` : ""}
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
                <span class="chip">${esc(d.date || dateTime(d.timestamp) || d.id || "")}</span>
                ${d.score != null ? `<span class="chip x">Score ${Number(d.score).toFixed(2)}</span>` : ""}
              </div>
              <div class="msg">${esc(d.summary || d.document || d.text || "")}</div>
            </div>
            ${d.id != null ? `<button class="x" data-act="core-diary-del" data-id="${esc(d.id)}" title="${this._t("Eintrag löschen", "Delete entry")}">×</button>` : ""}
          </div>`
        )
        .join("")}</div>`;
    }

    if (this._memSub === "core_graph") {
      return `<div class="list scroll-list">${items
        .map(
          (g) => `<div class="triplet">
            <div class="tflow">
              <span class="tnode">${esc(g.source || g.subject || "")}</span>
              <span class="trel">${esc(g.relation || g.predicate || "")}</span>
              <span class="tnode">${esc(g.target || g.object || "")}</span>
            </div>
            <button class="x" data-act="core-graph-del" data-src="${esc(g.source || g.subject || "")}" data-rel="${esc(g.relation || g.predicate || "")}" data-dst="${esc(g.target || g.object || "")}" title="${this._t("Fakt löschen", "Delete fact")}">×</button>
          </div>`
        )
        .join("")}</div>`;
    }

    return "";
  }

  _renderCoreMemListOnly() {
    const slot = this.shadowRoot?.getElementById("cm-list-slot");
    if (slot) slot.innerHTML = this._coreMemListHtml();
  }

  _viewPluginMemory() {
    const isDe = this._isDe();
    const m = this._memory;
    const notes = m?.notes || [];
    const byOwner = {};
    for (const n of notes) {
      const owner = n.owner || this._t("Allgemein", "General");
      (byOwner[owner] ||= []).push(n);
    }

    const listHtml = notes.length
      ? Object.entries(byOwner)
          .map(
            ([owner, arr]) => `<div class="owner">${esc(owner)} (${arr.length})</div>
              <div class="list">${arr
                .map(
                  (n) => `<div class="item">
                    <div class="grow">
                      <div class="t"><span>${esc(dateTime(n.created_at || n.time) || ago(n.created_at || n.time, isDe))}</span></div>
                      <div class="msg">${esc(n.text || n.content || "")}</div>
                    </div>
                    <button class="x" data-act="mem-forget" data-id="${esc(n.id)}" title="${this._t("Vergessen", "Forget")}">×</button>
                  </div>`
                )
                .join("")}</div>`
          )
          .join("")
      : `<div class="empty">${this._t("Noch keine Plugin-Notizen gespeichert.", "No plugin notes saved yet.")}</div>`;

    return `<div class="cols">
      ${this._sectionCard("memory")}
      <div class="card">
        <h2>${this._t("Plugin-Notizen & Fakten", "Plugin Notes & Facts")}</h2>
        <div class="sub">${this._t(
          "Lokale Notizen, die das AI Plugin direkt in Home Assistant speichert.",
          "Local notes stored directly by AI Plugin inside Home Assistant."
        )}</div>
        <div class="scroll-list">${m ? listHtml : `<div class="loading">${this._t("Lade Notizen…", "Loading notes…")}</div>`}</div>
        <div class="addfact">
          <input id="mem-new-owner" placeholder="${this._t("Person / Bereich", "Person / Scope")}">
          <input id="mem-new-text" placeholder="${this._t("Neuen Fakt oder Notiz merken…", "Remember new fact or note…")}">
          <button class="btn sm" data-act="mem-add">${this._t("Merken", "Add")}</button>
        </div>
      </div>
    </div>`;
  }

  // ── VIEW 7: TOOLS & MCP ────────────────────────────────────────────────

  _viewTools() {
    const servers = this._mcpEdit || [];
    const presets = this._mcp?.presets || [];
    const srvCards = servers
      .map((srv, idx) => {
        const st = (this._mcp?.servers || [])[idx] || {};
        const envs = Object.entries(srv.env || {});
        return `<div class="server">
          <div class="top">
            <span class="dot ${srv.enabled === false ? "" : st.connected ? "ok" : "warn"}"></span>
            <div class="grow"><b>${esc(srv.name || `Server ${idx + 1}`)}</b> ${st.tools_count != null ? `<span class="small">(${st.tools_count} tools)</span>` : ""}</div>
            <label class="switch"><input type="checkbox" data-mcp-idx="${idx}" data-mcp-k="enabled" ${srv.enabled !== false ? "checked" : ""}><i></i></label>
            <button class="x" data-act="mcp-del" data-idx="${idx}" title="${this._t("Server entfernen", "Remove server")}">×</button>
          </div>
          <div class="form-grid">
            <div class="fg"><label>Name</label><input data-mcp-idx="${idx}" data-mcp-k="name" value="${esc(srv.name || "")}"></div>
            <div class="fg">
              <label>Transport</label>
              <select data-mcp-idx="${idx}" data-mcp-k="transport">
                <option value="stdio" ${(srv.transport || "stdio") === "stdio" ? "selected" : ""}>stdio</option>
                <option value="sse" ${srv.transport === "sse" ? "selected" : ""}>sse</option>
                <option value="streamable_http" ${srv.transport === "streamable_http" ? "selected" : ""}>streamable_http</option>
              </select>
            </div>
            ${(srv.transport || "stdio") === "stdio"
              ? `<div class="fg"><label>Command</label><input class="mono" data-mcp-idx="${idx}" data-mcp-k="command" value="${esc(srv.command || "")}"></div>
                 <div class="fg"><label>Args</label><input class="mono" data-mcp-idx="${idx}" data-mcp-k="args" value="${esc(Array.isArray(srv.args) ? srv.args.join(" ") : srv.args || "")}"></div>`
              : `<div class="fg full"><label>URL</label><input class="mono" data-mcp-idx="${idx}" data-mcp-k="url" value="${esc(srv.url || "")}"></div>`}
          </div>
          ${envs.length
            ? `<div class="list">${envs
                .map(
                  ([ek, ev]) => `<div class="envrow">
                    <input class="mono" value="${esc(ek)}" readonly>
                    <input class="mono" data-mcp-idx="${idx}" data-mcp-env="${esc(ek)}" value="${esc(ev)}">
                    <button class="x" data-act="mcp-env-del" data-idx="${idx}" data-ek="${esc(ek)}">×</button>
                  </div>`
                )
                .join("")}</div>`
            : ""}
          <div class="row wrap">
            <button class="btn ghost sm" data-act="mcp-env-add" data-idx="${idx}">+ Env</button>
            <button class="btn ghost sm" data-act="mcp-test" data-idx="${idx}">${this._t("Verbindung testen", "Test server")}</button>
          </div>
        </div>`;
      })
      .join("");

    return `<div class="cols">
      ${this._sectionCard("tools")}
      ${this._sectionCard("web_search")}
      ${this._settings?.admin_mcp ? this._sectionCard("admin_mcp") : ""}
      <div class="card wide">
        <div class="row wrap" style="justify-content:space-between; margin-bottom:10px;">
          <h2 style="margin:0; flex:1;">MCP-Server (Model Context Protocol)</h2>
          ${presets.map((p) => `<button class="btn ghost sm" data-act="mcp-preset" data-preset="${esc(p.id || p.name)}">+ ${esc(p.name || p.id)}</button>`).join("")}
          <button class="btn sm" data-act="mcp-add">+ ${this._t("Eigener MCP-Server", "Custom MCP Server")}</button>
        </div>
        ${servers.length
          ? `<div class="cols">${srvCards}</div>`
          : `<div class="empty">${this._t("Keine externen MCP-Server konfiguriert.", "No external MCP servers configured.")}</div>`}
      </div>
    </div>`;
  }

  // ── DYNAMIC SCHEMA FORM RENDERER ───────────────────────────────────────

  _val(secId, key) {
    if (this._edits[secId] && key in this._edits[secId]) {
      return this._edits[secId][key];
    }
    return this._settings?.[secId]?.values?.[key];
  }

  _fieldLabel(secId, key) {
    const f = this._settings?.[secId]?.fields?.find((x) => x.key === key);
    return f?.label || key;
  }

  _sectionCard(secId, opts = {}) {
    const sec = this._settings?.[secId];
    if (!sec) return "";
    const title = opts.title || sec.title || secId;
    const sub = opts.sub !== undefined ? opts.sub : sec.description || "";
    const fields = (sec.fields || []).map((f) => this._field(secId, f)).join("");
    return `<div class="card ${opts.wide ? "wide" : ""}">
      <h2>${esc(title)}</h2>
      ${sub ? `<div class="sub">${esc(sub)}</div>` : ""}
      <div class="fields">${fields}</div>
      ${opts.after || ""}
    </div>`;
  }

  _field(secId, f) {
    const key = f.key;
    const val = this._val(secId, key);
    const dirty = Boolean(this._edits[secId] && key in this._edits[secId]);
    const err = this._errors[`${secId}.${key}`] || this._errors[key] || "";
    const sel = f.selector || {};
    const attrs = `data-sec="${esc(secId)}" data-key="${esc(key)}"`;

    if (sel.boolean !== undefined || typeof val === "boolean") {
      return `<div class="field bool ${dirty ? "dirty" : ""}">
        <label>${esc(f.label || key)}</label>
        <label class="switch"><input type="checkbox" ${attrs} ${val ? "checked" : ""}><i></i></label>
        ${f.help ? `<div class="help">${esc(f.help)}</div>` : ""}
        ${err ? `<div class="err">${esc(err)}</div>` : ""}
      </div>`;
    }

    if (sel.select) {
      const options = (sel.select.options || []).map((o) =>
        typeof o === "string" ? { value: o, label: o } : o
      );
      return `<div class="field ${dirty ? "dirty" : ""}">
        <label>${esc(f.label || key)}</label>
        <select ${attrs}>
          ${options.map((o) => `<option value="${esc(o.value)}" ${String(o.value) === String(val ?? "") ? "selected" : ""}>${esc(o.label)}</option>`).join("")}
        </select>
        ${f.help ? `<div class="help">${esc(f.help)}</div>` : ""}
        ${err ? `<div class="err">${esc(err)}</div>` : ""}
      </div>`;
    }

    if (sel.number) {
      const n = sel.number;
      const hasRange = n.min != null && n.max != null && n.mode !== "box";
      return `<div class="field ${dirty ? "dirty" : ""}">
        <label>${esc(f.label || key)}</label>
        <div class="row">
          ${hasRange ? `<input type="range" ${attrs} min="${n.min}" max="${n.max}" step="${n.step || 1}" value="${esc(val ?? n.min)}">` : ""}
          <input class="num" type="number" ${attrs} ${n.min != null ? `min="${n.min}"` : ""} ${n.max != null ? `max="${n.max}"` : ""} step="${n.step || "any"}" value="${esc(val ?? "")}">
          ${n.unit_of_measurement ? `<span class="unit">${esc(n.unit_of_measurement)}</span>` : ""}
        </div>
        ${f.help ? `<div class="help">${esc(f.help)}</div>` : ""}
        ${err ? `<div class="err">${esc(err)}</div>` : ""}
      </div>`;
    }

    if (sel.template !== undefined || sel.text?.multiline || f.multiline) {
      return `<div class="field stack ${dirty ? "dirty" : ""}">
        <label>${esc(f.label || key)}</label>
        <textarea ${attrs}>${esc(val ?? "")}</textarea>
        ${f.help ? `<div class="help">${esc(f.help)}</div>` : ""}
        ${err ? `<div class="err">${esc(err)}</div>` : ""}
      </div>`;
    }

    const isSecret = sel.text?.type === "password" || f.secret || /key|token|password|secret/i.test(key);
    if (key === "model" && Array.isArray(this._models) && this._models.length) {
      return `<div class="field ${dirty ? "dirty" : ""}">
        <label>${esc(f.label || key)}</label>
        <div class="row">
          <input list="dl-models-${esc(secId)}" ${attrs} class="mono" value="${esc(val ?? "")}">
          <datalist id="dl-models-${esc(secId)}">${this._models.map((m) => `<option value="${esc(m)}">`).join("")}</datalist>
          <button type="button" class="btn ghost sm" data-act="models-scan" title="${this._t("Modelle abrufen", "Fetch models")}">↻</button>
        </div>
        ${f.help ? `<div class="help">${esc(f.help)}</div>` : ""}
        ${err ? `<div class="err">${esc(err)}</div>` : ""}
      </div>`;
    }

    const displayVal = Array.isArray(val) ? val.join(", ") : val ?? "";
    return `<div class="field ${dirty ? "dirty" : ""}">
      <label>${esc(f.label || key)}</label>
      <div class="row">
        <input type="${isSecret ? "password" : "text"}" ${attrs} class="${isSecret || /url|host|model|prefix/i.test(key) ? "mono" : ""}" value="${esc(displayVal)}" placeholder="${isSecret ? "••••••••" : ""}">
        ${key === "model" ? `<button type="button" class="btn ghost sm" data-act="models-scan" title="${this._t("Modelle abrufen", "Fetch models")}">↻</button>` : ""}
      </div>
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
    const tabBtn = e.target.closest("[data-tab]");
    if (tabBtn) {
      const t = tabBtn.dataset.tab;
      if (TABS.some((x) => x.id === t)) {
        this._tab = t;
        if (this._agentMode) {
          this._agentMode = false;
          this.removeAttribute("agent-mode");
        }
        try {
          localStorage.setItem("ai_studio_panel_tab", t);
        } catch (_e) {
          /* ignore */
        }
        this._render();
        this._loadTabData();
      }
      return;
    }

    const coreSubBtn = e.target.closest("[data-coresub]");
    if (coreSubBtn) {
      this._coreSub = coreSubBtn.dataset.coresub;
      this._renderMain();
      this._loadCoreDetails();
      return;
    }

    const memSubBtn = e.target.closest("[data-memsub]");
    if (memSubBtn) {
      this._memSub = memSubBtn.dataset.memsub;
      this._renderMain();
      this._loadTabData();
      return;
    }

    const actEl = e.target.closest("[data-act]");
    if (!actEl) return;
    const act = actEl.dataset.act;

    if (act === "menu") {
      this.dispatchEvent(new CustomEvent("hass-toggle-menu", { bubbles: true, composed: true }));
      return;
    }
    if (act === "toggle-theme") {
      this._applyTheme(this._theme === "home_assistant" ? "ai_studio" : "home_assistant", true);
      return;
    }
    if (act === "toggle-agent") {
      if (this._agentMode) this._closeAgentMode();
      else this._openAgentMode();
      return;
    }
    if (act === "confirm-yes") return this._closeConfirm(true);
    if (act === "confirm-no") return this._closeConfirm(false);
    if (act === "rename-cancel") return this._closeRenameModal();
    if (act === "rename-save") return this._submitRenameModal();
    if (act === "ag-settings") return this._openAgentSettingsModal();
    if (act === "ag-settings-cancel") return this._closeAgentSettingsModal();
    if (act === "ag-settings-save") return this._submitAgentSettingsModal();

    // Agent actions
    if (act === "ag-new") return this._newAgentChat();
    if (act === "ag-side") {
      this._agentSideOpen = !this._agentSideOpen;
      this._renderMain();
      return;
    }
    if (act === "ag-select") return this._selectAgentChat(actEl.dataset.id);
    if (act === "ag-rename") {
      e.stopPropagation();
      return this._openRenameModal(actEl.dataset.id);
    }
    if (act === "ag-del") {
      e.stopPropagation();
      return this._deleteAgentChat(actEl.dataset.id);
    }
    if (act === "ag-img-pick") {
      this.shadowRoot.getElementById("ag-file")?.click();
      return;
    }
    if (act === "ag-img-rm") {
      this._agentPendingImgs.splice(Number(actEl.dataset.i), 1);
      this._renderPendingAttachmentsOnly();
      return;
    }
    if (act === "ag-file-rm") {
      this._agentPendingFiles.splice(Number(actEl.dataset.i), 1);
      this._renderPendingAttachmentsOnly();
      return;
    }
    if (act === "ag-send") return this._sendAgentMessage();
    if (act === "ag-stop") {
      this._stopAgentStream();
      this._renderMain();
      return;
    }
    if (act === "copy-code") {
      const code = this._codeBlocks[Number(actEl.dataset.idx)] || "";
      const ok = await this._copyText(code);
      this._toast(ok ? this._t("Code kopiert.", "Code copied.") : this._t("Kopieren fehlgeschlagen.", "Copy failed."), !ok);
      return;
    }

    // Studio & Settings actions
    if (act === "recheck") {
      await Promise.all([this._loadStatus(), this._loadCoreStatus()]);
      this._render();
      return;
    }
    if (act === "reload") {
      this._busy = true;
      this._renderMain();
      try {
        await this._hass.callService("homeassistant", "reload_config_entry", { entry_id: this._entryId });
        await this._loadAll();
        this._toast(this._t("Integration neu geladen.", "Integration reloaded."));
      } catch (err) {
        this._toast(err.message || String(err), true);
      } finally {
        this._busy = false;
        this._renderMain();
      }
      return;
    }
    if (act === "discard") {
      this._edits = {};
      this._errors = {};
      if (this._mcp) this._mcpEdit = JSON.parse(JSON.stringify(this._mcp.servers));
      this._render();
      return;
    }
    if (act === "saveall") {
      this._busy = true;
      this._errors = {};
      this._renderSaveBar();
      try {
        if (Object.keys(this._edits).some((k) => Object.keys(this._edits[k]).length)) {
          const res = await this._ws("ai_plugin/settings/save", { edits: this._edits });
          if (res?.errors && Object.keys(res.errors).length) {
            this._errors = res.errors;
            this._toast(this._t("Bitte Eingaben prüfen.", "Please check highlighted fields."), true);
            this._busy = false;
            this._render();
            return;
          }
          this._edits = {};
        }
        if (this._mcpDirty()) {
          await this._ws("ai_plugin/mcp/save", { servers: this._mcpEdit });
          this._mcp = await this._ws("ai_plugin/mcp");
          this._mcpEdit = JSON.parse(JSON.stringify(this._mcp.servers));
        }
        await this._loadAll();
        this._toast(this._t("Einstellungen gespeichert.", "Settings saved."));
      } catch (err) {
        this._toast(err.message || String(err), true);
      } finally {
        this._busy = false;
        this._render();
      }
      return;
    }
    if (act === "models-scan") {
      try {
        const r = await this._ws("ai_plugin/models");
        this._models = r.models || [];
        this._renderMain();
        this._toast(this._t(`${this._models.length} Modelle gefunden.`, `Found ${this._models.length} models.`));
      } catch (err) {
        this._toast(err.message || String(err), true);
      }
      return;
    }

    // AI Core actions
    if (act === "core-test") {
      try {
        const r = await this._ws("ai_plugin/core/test");
        this._coreTestResult = { ok: Boolean(r.ok), msg: r.message || (r.ok ? "OK" : "Fehler") };
        await this._loadCoreStatus();
        this._render();
      } catch (err) {
        this._coreTestResult = { ok: false, msg: err.message || String(err) };
        this._renderMain();
      }
      return;
    }
    if (act === "core-wol") {
      try {
        await this._ws("ai_plugin/core/wol");
        this._toast(this._t("Wake-on-LAN Paket gesendet.", "Wake-on-LAN packet sent."));
      } catch (err) {
        this._toast(err.message || String(err), true);
      }
      return;
    }
    if (act === "core-load" || act === "core-unload") {
      try {
        await this._ws(`ai_plugin/core/ollama/${act === "core-load" ? "load" : "unload"}`);
        await this._loadCoreStatus();
        this._render();
        this._toast(act === "core-load" ? this._t("Modell in VRAM geladen.", "Model loaded into VRAM.") : this._t("Modell aus VRAM entladen.", "Model unloaded from VRAM."));
      } catch (err) {
        this._toast(err.message || String(err), true);
      }
      return;
    }
    if (act === "core-action") {
      try {
        await this._ws("ai_plugin/core/action", { action: actEl.dataset.action });
        await this._loadCoreStatus();
        this._render();
        this._toast(this._t("Aktion ausgeführt.", "Action executed."));
      } catch (err) {
        this._toast(err.message || String(err), true);
      }
      return;
    }
    if (act === "core-sleep") {
      const ok = await this._confirm(
        this._t("AI Core schlafen legen?", "Put AI Core to sleep?"),
        this._t("Offene Nachrichten werden archiviert und der Host fährt herunter / geht in Standby.", "Pending messages will be archived and the host will shut down / suspend."),
        this._t("Schlafen legen", "Sleep now"),
        true
      );
      if (!ok) return;
      try {
        await this._ws("ai_plugin/core/sleep");
        this._toast(this._t("Sleep-Signal gesendet.", "Sleep signal sent."));
        await this._loadCoreStatus();
        this._render();
      } catch (err) {
        this._toast(err.message || String(err), true);
      }
      return;
    }
    if (act === "core-models-refresh") {
      try {
        const r = await this._ws("ai_plugin/core/ollama/models");
        this._coreModels = r.installed || [];
        this._renderMain();
      } catch (err) {
        this._toast(err.message || String(err), true);
      }
      return;
    }
    if (act === "core-cfg-save") {
      const g = (id) => this.shadowRoot.getElementById(`cc-${id}`);
      const payload = {
        ollama_url: g("ollama_url")?.value.trim(),
        model_name: g("model_name")?.value,
        embed_model: g("embed_model")?.value.trim(),
        warmup_on_start: Boolean(g("warmup_on_start")?.checked),
        qwen_tts_enabled: Boolean(g("qwen_tts_enabled")?.checked),
        qwen_real_url: g("qwen_real_url")?.value.trim(),
        ha_enabled: Boolean(g("ha_enabled")?.checked),
        ha_url: g("ha_url")?.value.trim(),
        half_life_days: Number(g("half_life_days")?.value),
        top_diary_hits: Number(g("top_diary_hits")?.value),
        vector_weight: Number(g("vector_weight")?.value),
        bm25_weight: Number(g("bm25_weight")?.value),
        vector_pool_size: Number(g("vector_pool_size")?.value),
        recent_history_limit: Number(g("recent_history_limit")?.value),
        graph_max_per_word: Number(g("graph_max_per_word")?.value),
        graph_max_total: Number(g("graph_max_total")?.value),
        ha_buffer_limit: Number(g("ha_buffer_limit")?.value),
        archive_retention_limit: Number(g("archive_retention_limit")?.value),
        idle_archive_seconds: Number(g("idle_archive_seconds")?.value),
        idle_check_interval: Number(g("idle_check_interval")?.value),
        archiver_timeout_seconds: Number(g("archiver_timeout_seconds")?.value),
        sleep_mode: g("sleep_mode")?.value,
        primary_speaker: g("primary_speaker")?.value.trim(),
        guest_speaker: g("guest_speaker")?.value.trim(),
        ephemeral_prefixes: parseList(g("ephemeral_prefixes")?.value),
        server_host: g("server_host")?.value.trim(),
        server_port: Number(g("server_port")?.value),
        chroma_path: g("chroma_path")?.value.trim(),
        chroma_collection: g("chroma_collection")?.value.trim(),
        kuzu_path: g("kuzu_path")?.value.trim(),
        db_name: g("db_name")?.value.trim(),
      };
      try {
        const r = await this._ws("ai_plugin/core/config/save", { config: payload });
        this._coreRestartFields = r.restart_required || [];
        await this._loadCoreDetails();
        this._toast(this._t("AI Core Konfiguration gespeichert.", "AI Core configuration saved."));
      } catch (err) {
        this._toast(err.message || String(err), true);
      }
      return;
    }
    if (act === "insert-ph") {
      const ta = this.shadowRoot.getElementById("cc-archiver_prompt");
      const ph = actEl.dataset.ph || "";
      if (ta && ph) {
        const start = ta.selectionStart ?? ta.value.length;
        const end = ta.selectionEnd ?? ta.value.length;
        ta.value = ta.value.slice(0, start) + ph + ta.value.slice(end);
        ta.focus();
        ta.selectionStart = ta.selectionEnd = start + ph.length;
        const chips = this.shadowRoot.getElementById("cc-prompt-chips");
        if (chips) chips.innerHTML = this._promptChipsHtml(ta.value);
      }
      return;
    }
    if (act === "core-prompt-save" || act === "core-prompt-reset") {
      if (act === "core-prompt-reset") {
        const ok = await this._confirm(
          this._t("Archivar-Prompt zurücksetzen?", "Reset archiver prompt?"),
          this._t("Der benutzerdefinierte Prompt wird durch den Standard-Prompt ersetzt.", "Your custom prompt will be replaced with the built-in default."),
          this._t("Zurücksetzen", "Reset"),
          true
        );
        if (!ok) return;
      }
      const prompt = act === "core-prompt-reset" ? "" : this.shadowRoot.getElementById("cc-archiver_prompt")?.value ?? "";
      try {
        await this._ws("ai_plugin/core/config/save", { config: { archiver_prompt: prompt } });
        await this._loadCoreDetails();
        this._toast(this._t("Archivar-Prompt aktualisiert.", "Archiver prompt updated."));
      } catch (err) {
        this._toast(err.message || String(err), true);
      }
      return;
    }
    if (act === "core-secret-set") {
      const key = actEl.dataset.key;
      const inp = this.shadowRoot.getElementById(key === "HA_TOKEN" ? "cs-ha-token" : "cs-admin-key");
      const value = (inp?.value || "").trim();
      if (!value) return;
      try {
        await this._ws("ai_plugin/core/secrets/set", { key, value });
        if (inp) inp.value = "";
        await this._loadCoreDetails();
        this._toast(`${key} ${this._t("gespeichert.", "saved.")}`);
      } catch (err) {
        this._toast(err.message || String(err), true);
      }
      return;
    }
    if (act === "core-secret-rotate") {
      const ok = await this._confirm(
        this._t("ADMIN_API_KEY rotieren?", "Rotate ADMIN_API_KEY?"),
        this._t("Erzeugt einen neuen Key auf AI Core und aktualisiert ihn automatisch in Home Assistant.", "Generates a new key on AI Core and updates it automatically in Home Assistant."),
        this._t("Rotieren", "Rotate")
      );
      if (!ok) return;
      try {
        const r = await this._ws("ai_plugin/core/secrets/rotate");
        this._rotatedKey = r.key || null;
        await this._loadCoreDetails();
        this._toast(this._t("ADMIN_API_KEY rotiert & synchronisiert.", "ADMIN_API_KEY rotated & synced."));
      } catch (err) {
        this._toast(err.message || String(err), true);
      }
      return;
    }
    if (act === "core-sec-save") {
      const g = (id) => this.shadowRoot.getElementById(`cs-${id}`);
      const payload = {
        protect_sleep: Boolean(g("protect_sleep")?.checked),
        protect_wake: Boolean(g("protect_wake")?.checked),
        protect_chat: Boolean(g("protect_chat")?.checked),
        protect_tts: Boolean(g("protect_tts")?.checked),
        protect_models: Boolean(g("protect_models")?.checked),
        ip_whitelist_enabled: Boolean(g("ip_whitelist_enabled")?.checked),
        ip_whitelist: parseList(g("ip_whitelist")?.value),
        trusted_proxies: parseList(g("trusted_proxies")?.value),
        allowed_origins: parseList(g("allowed_origins")?.value),
      };
      try {
        await this._ws("ai_plugin/core/config/save", { config: payload });
        await this._loadCoreDetails();
        this._toast(this._t("Sicherheitseinstellungen gespeichert.", "Security settings saved."));
      } catch (err) {
        this._toast(err.message || String(err), true);
      }
      return;
    }
    if (act === "core-manifest") {
      try {
        const r = await this._ws("ai_plugin/core/manifest");
        this._coreManifest = r.manifest || r;
        this._renderMain();
      } catch (err) {
        this._toast(err.message || String(err), true);
      }
      return;
    }
    if (act === "core-logs-refresh") {
      try {
        const r = await this._ws("ai_plugin/core/logs", { limit: 180 });
        this._coreLogs = r.entries || [];
        this._renderCoreLogsOnly();
      } catch (err) {
        this._toast(err.message || String(err), true);
      }
      return;
    }

    // Memory actions
    if (act === "core-mem-refresh") return this._loadCoreMemory(true);
    if (act === "core-buf-del" || act === "core-diary-del") {
      const ep = act === "core-buf-del" ? "ai_plugin/core/memory/buffer/delete" : "ai_plugin/core/memory/diary/delete";
      try {
        await this._ws(ep, { id: actEl.dataset.id });
        await this._loadCoreMemory(true);
        this._toast(this._t("Eintrag gelöscht.", "Entry deleted."));
      } catch (err) {
        this._toast(err.message || String(err), true);
      }
      return;
    }
    if (act === "core-graph-del") {
      try {
        await this._ws("ai_plugin/core/memory/graph/delete", {
          source: actEl.dataset.src,
          relation: actEl.dataset.rel,
          target: actEl.dataset.dst,
        });
        await this._loadCoreMemory(true);
        this._toast(this._t("Graph-Fakt gelöscht.", "Graph fact deleted."));
      } catch (err) {
        this._toast(err.message || String(err), true);
      }
      return;
    }
    if (act === "mem-add") {
      const owner = (this.shadowRoot.getElementById("mem-new-owner")?.value || "").trim();
      const text = (this.shadowRoot.getElementById("mem-new-text")?.value || "").trim();
      if (!text) return;
      try {
        await this._ws("ai_plugin/memory/add", { owner, text });
        this._memory = await this._ws("ai_plugin/memory");
        this._renderMain();
        this._toast(this._t("Notiz gespeichert.", "Note saved."));
      } catch (err) {
        this._toast(err.message || String(err), true);
      }
      return;
    }
    if (act === "mem-forget") {
      try {
        await this._ws("ai_plugin/memory/forget", { id: actEl.dataset.id });
        this._memory = await this._ws("ai_plugin/memory");
        this._renderMain();
      } catch (err) {
        this._toast(err.message || String(err), true);
      }
      return;
    }

    // Voice actions
    if (act === "voice-enroll") {
      const person = actEl.dataset.person;
      const dev = this.shadowRoot.getElementById(`vp-dev-${person}`)?.value;
      try {
        await this._ws("ai_plugin/voice/enroll", { person, device_id: dev });
        this._toast(this._t("Stimmaufnahme gestartet.", "Voice enrollment started."));
      } catch (err) {
        this._toast(err.message || String(err), true);
      }
      return;
    }
    if (act === "voice-del") {
      try {
        await this._ws("ai_plugin/voice/delete", { person: actEl.dataset.person });
        this._voice = await this._ws("ai_plugin/voice");
        this._renderMain();
      } catch (err) {
        this._toast(err.message || String(err), true);
      }
      return;
    }

    // MCP actions
    if (act === "mcp-add") {
      this._mcpEdit.push({ name: "mcp-server", transport: "stdio", command: "", args: [], env: {}, enabled: true });
      this._renderMain();
      return;
    }
    if (act === "mcp-preset") {
      try {
        const r = await this._ws("ai_plugin/mcp/preset", { preset: actEl.dataset.preset });
        if (r?.server) {
          this._mcpEdit.push(r.server);
          this._renderMain();
        }
      } catch (err) {
        this._toast(err.message || String(err), true);
      }
      return;
    }
    if (act === "mcp-del") {
      this._mcpEdit.splice(Number(actEl.dataset.idx), 1);
      this._renderMain();
      return;
    }
    if (act === "mcp-env-add") {
      const k = prompt("ENV Key:");
      if (!k) return;
      const srv = this._mcpEdit[Number(actEl.dataset.idx)];
      srv.env = { ...(srv.env || {}), [k.trim()]: "" };
      this._renderMain();
      return;
    }
    if (act === "mcp-env-del") {
      const srv = this._mcpEdit[Number(actEl.dataset.idx)];
      if (srv?.env) delete srv.env[actEl.dataset.ek];
      this._renderMain();
      return;
    }
    if (act === "mcp-test") {
      try {
        const srv = this._mcpEdit[Number(actEl.dataset.idx)];
        const r = await this._ws("ai_plugin/mcp/test", { server: srv });
        this._toast(r?.ok ? this._t(`Verbunden (${r.tools || 0} Tools)`, `Connected (${r.tools || 0} tools)`) : r?.error || "Fehler", !r?.ok);
      } catch (err) {
        this._toast(err.message || String(err), true);
      }
    }
  }

  async _onInput(e, isChange) {
    const t = e.target;

    if (t.dataset.act === "entry" && isChange) {
      this._entryId = t.value;
      this._edits = {};
      this._errors = {};
      this._mcpEdit = null;
      await this._loadAll();
      return;
    }

    if (t.id === "ag-input") {
      this._agentDraft = t.value;
      t.style.height = "auto";
      t.style.height = `${Math.min(210, t.scrollHeight)}px`;
      return;
    }
    if (t.id === "ag-file" && isChange) {
      if (t.files?.length) await this._handleUploadFiles(t.files);
      t.value = "";
      return;
    }
    if (t.id === "ag-mem-toggle" && isChange) {
      this._agentMemory = Boolean(t.checked);
      if (this._agentChat?.id) {
        try {
          const r = await this._ws("ai_plugin/agent/update", {
            chat_id: this._agentChat.id,
            memory: this._agentMemory,
          });
          if (r?.chat) this._upsertAgentSummary(r.chat);
        } catch (err) {
          this._toast(err.message || String(err), true);
        }
      }
      this._renderMain();
      return;
    }
    if (t.id === "ag-set-max-chats") {
      this._updateAgentSettingsWarning();
      return;
    }

    if (t.id === "cc-unlock-embed" && isChange) {
      const inp = this.shadowRoot.getElementById("cc-embed_model");
      if (inp) inp.disabled = !t.checked;
      return;
    }
    if (t.id === "cc-archiver_prompt") {
      const chips = this.shadowRoot.getElementById("cc-prompt-chips");
      if (chips) chips.innerHTML = this._promptChipsHtml(t.value);
      return;
    }
    if (t.id === "cc-log-level" || t.id === "cc-log-search") {
      if (t.id === "cc-log-level") this._logLevel = t.value;
      if (t.id === "cc-log-search") this._logFilter = t.value;
      this._renderCoreLogsOnly();
      return;
    }
    if (t.id === "cm-search" || t.id === "cm-buf-filter") {
      if (t.id === "cm-search") this._coreMemSearch = t.value;
      if (t.id === "cm-buf-filter") this._coreBufFilter = t.value;
      clearTimeout(this._cmTimer);
      this._cmTimer = setTimeout(() => this._loadCoreMemory(true), 220);
      return;
    }

    // MCP live edits
    if (t.dataset.mcpIdx !== undefined) {
      const srv = this._mcpEdit?.[Number(t.dataset.mcpIdx)];
      if (!srv) return;
      if (t.dataset.mcpEnv !== undefined) {
        srv.env[t.dataset.mcpEnv] = t.value;
      } else {
        const k = t.dataset.mcpK;
        if (k === "enabled") srv.enabled = Boolean(t.checked);
        else if (k === "args") srv.args = t.value.trim() ? t.value.trim().split(/\s+/) : [];
        else srv[k] = t.value;
        if (k === "transport" && isChange) this._renderMain();
      }
      this._renderSaveBar();
      this._renderNav();
      return;
    }

    // Schema settings edits
    const sec = t.dataset.sec;
    const key = t.dataset.key;
    if (!sec || !key) return;
    let val;
    if (t.type === "checkbox") val = Boolean(t.checked);
    else if (t.type === "number" || t.type === "range") {
      val = t.value === "" ? "" : Number(t.value);
      const wrap = t.closest(".row");
      if (wrap) {
        for (const sib of wrap.querySelectorAll("input")) {
          if (sib !== t) sib.value = t.value;
        }
      }
    } else {
      const orig = this._settings?.[sec]?.values?.[key];
      val = Array.isArray(orig) ? parseList(t.value) : t.value;
    }

    this._edits[sec] ||= {};
    const base = this._settings?.[sec]?.values?.[key];
    if (JSON.stringify(val) === JSON.stringify(base)) {
      delete this._edits[sec][key];
    } else {
      this._edits[sec][key] = val;
    }
    t.closest(".field")?.classList.toggle("dirty", key in this._edits[sec]);
    this._renderNav();
    this._renderSaveBar();
  }

  _onKeyDown(e) {
    const t = e.target;
    if (t.id === "ag-input" && e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      this._sendAgentMessage();
      return;
    }
    if (t.id === "rename-input") {
      if (e.key === "Enter") {
        e.preventDefault();
        this._submitRenameModal();
      } else if (e.key === "Escape") {
        this._closeRenameModal();
      }
      return;
    }
    if (t.id === "ag-set-max-chats" || t.id === "ag-set-max-messages") {
      if (e.key === "Enter") {
        e.preventDefault();
        this._submitAgentSettingsModal();
      } else if (e.key === "Escape") {
        this._closeAgentSettingsModal();
      }
      return;
    }
    if (e.key === "Escape") {
      if (this._renameChatId) this._closeRenameModal();
      if (this._confirmResolve) this._closeConfirm(false);
    }
  }

  _onPaste(e) {
    if (!this._agentMode) return;
    const files = e.clipboardData?.files;
    if (files?.length) {
      e.preventDefault();
      this._handleUploadFiles(files);
    }
  }

  _toast(msg, bad = false) {
    const box = this.shadowRoot?.getElementById("toast");
    if (!box) return;
    box.innerHTML = `<div class="toast ${bad ? "bad" : ""}">${esc(msg)}</div>`;
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      if (box) box.innerHTML = "";
    }, 3800);
  }
}

if (!customElements.get("ai-studio-panel")) {
  customElements.define("ai-studio-panel", AIStudioPanel);
}