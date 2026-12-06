/*
 * AI Studio — Stylesheet (Glass Design & Native Home Assistant Theme)
 */

export const STYLE = `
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