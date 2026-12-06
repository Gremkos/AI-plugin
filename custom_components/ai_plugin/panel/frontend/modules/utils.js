/*
 * AI Studio — Constants, Localization & Helper Utilities
 */

export const THEME_KEY = "ai_studio_theme";
export const AGENT_MODE_KEY = "ai_studio_agent_mode";
export const MAX_CHAT_IMAGES = 4;
export const MAX_CHAT_FILES = 6;

export const IMAGE_EXTS = new Set(["png", "jpg", "jpeg", "webp", "gif", "bmp", "svg"]);
export const TEXT_FILE_EXTS = new Set([
  "txt", "md", "markdown", "json", "jsonl", "yaml", "yml", "toml", "ini", "cfg", "conf", "env",
  "csv", "tsv", "xml", "html", "htm", "css", "scss", "less",
  "js", "mjs", "cjs", "ts", "tsx", "jsx", "py", "pyw", "sh", "bash", "zsh", "ps1", "bat", "cmd",
  "sql", "c", "h", "cpp", "hpp", "cc", "cs", "java", "kt", "go", "rs", "rb", "php", "pl", "lua", "r",
  "swift", "dart", "vue", "svelte", "astro", "dockerfile", "makefile", "gitignore", "log", "diff", "patch"
]);
export const MAX_TEXT_FILE_BYTES = 512 * 1024;

export const STRINGS = {
  en: {
    subtitle: "AI Control Center",
    live: "Live",
    save: "Save",
    discard: "Discard",
    unsaved: "Unsaved changes",
    apply: "Apply",
    cancel: "Cancel",
    delete: "Delete",
    edit: "Edit",
    add: "Add",
    test: "Test",
    scan: "Scan",
    rescan: "Rescan",
    clear: "Clear",
    reload: "Reload",
    refresh: "Refresh",
    export: "Export",
    import: "Import",
    search: "Search",
    loading: "Loading AI Studio...",
    noEntry: "No AI-Plugin entry configured.",
    noEntryHint: "Add the AI-Plugin integration in Settings -> Devices & Services, then reload.",
    saved: "Settings saved.",
    saveFailed: "Save failed.",
    reloaded: "Entry reloaded.",
    cleared: "Cleared.",
    exported: "Backup exported.",
    imported: "Backup imported.",
    themeBtnGlass: "Theme: Glass",
    themeBtnHa: "Theme: HA",
    themeSwitchedGlass: "Switched to AI Studio Glass UI.",
    themeSwitchedHa: "Switched to Home Assistant Native Theme.",
    confirmDefault: "Confirm",
    confirmMsg: "Continue?",
    noChanges: "No changes to save.",
    online: "Online",
    offline: "Offline",
    unknown: "Unknown",
    empty: "None yet.",
    never: "never",
    justNow: "just now",
    enabled: "Enabled",
    disabled: "Disabled",
    agentBtn: "Agent",
    agentBtnBack: "Studio",
    agentTitle: "AI Agent",
    agentNewChat: "+ New Chat",
    agentChats: "Chats",
    agentRename: "Rename chat",
    agentDeleteChat: "Delete chat",
    agentDeleteChatMsg: "Permanently delete this chat history?",
    agentMemOn: "Memory ON",
    agentMemOff: "Memory OFF (Temp)",
    agentMemTip: "When enabled, the agent uses your saved facts & memory context.",
    agentPlaceholder: "Message AI Agent... (Enter to send, Shift+Enter for new line, paste or drop files/images)",
    agentAttach: "Attach files or images",
    agentSend: "Send",
    agentStop: "Stop",
    agentThinking: "Thinking...",
    agentEmptyTitle: "How can I help you today?",
    agentEmptySub: "Ask questions, control Home Assistant, analyze logs & code files, or attach images.",
    agentImgLimit: "Maximum 4 images per message.",
    agentFileLimit: "Maximum 6 files per message.",
    agentFileUnsupported: "Unsupported file type or binary file skipped.",
    agentFileTooLarge: "File truncated to 512 KB for context.",
    agentCopy: "Copy",
    agentCopied: "Copied!"
  },
  de: {
    subtitle: "KI-Steuerzentrale",
    live: "Live",
    save: "Speichern",
    discard: "Verwerfen",
    unsaved: "Ungespeicherte Änderungen",
    apply: "Anwenden",
    cancel: "Abbrechen",
    delete: "Löschen",
    edit: "Bearbeiten",
    add: "Hinzufügen",
    test: "Testen",
    scan: "Suchen",
    rescan: "Neu suchen",
    clear: "Leeren",
    reload: "Neu laden",
    refresh: "Aktualisieren",
    export: "Exportieren",
    import: "Importieren",
    search: "Suchen",
    loading: "AI Studio wird geladen...",
    noEntry: "Kein AI-Plugin-Eintrag konfiguriert.",
    noEntryHint: "Füge die Integration unter Einstellungen -> Geräte & Dienste hinzu und lade neu.",
    saved: "Einstellungen gespeichert.",
    saveFailed: "Speichern fehlgeschlagen.",
    reloaded: "Eintrag neu geladen.",
    cleared: "Geleert.",
    exported: "Backup exportiert.",
    imported: "Backup importiert.",
    themeBtnGlass: "Design: Glass",
    themeBtnHa: "Design: HA",
    themeSwitchedGlass: "Auf AI Studio Glass UI umgestellt.",
    themeSwitchedHa: "Auf Home Assistant Standard-Theme umgestellt.",
    confirmDefault: "Bestätigen",
    confirmMsg: "Fortfahren?",
    noChanges: "Keine Änderungen vorhanden.",
    online: "Online",
    offline: "Offline",
    unknown: "Unbekannt",
    empty: "Noch nichts vorhanden.",
    never: "nie",
    justNow: "gerade eben",
    enabled: "Aktiv",
    disabled: "Inaktiv",
    agentBtn: "Agent",
    agentBtnBack: "Studio",
    agentTitle: "KI-Agent",
    agentNewChat: "+ Neuer Chat",
    agentChats: "Chats",
    agentRename: "Chat umbenennen",
    agentDeleteChat: "Chat löschen",
    agentDeleteChatMsg: "Diesen Chatverlauf dauerhaft löschen?",
    agentMemOn: "Gedächtnis AN",
    agentMemOff: "Gedächtnis AUS (Temp)",
    agentMemTip: "Wenn aktiv, nutzt der Agent dein gespeichertes Gedächtnis & Fakten.",
    agentPlaceholder: "Nachricht an KI-Agent... (Enter = Senden, Shift+Enter = Neue Zeile, Dateien/Bilder einfügen)",
    agentAttach: "Dateien oder Bilder anhängen",
    agentSend: "Senden",
    agentStop: "Stopp",
    agentThinking: "Denkt nach...",
    agentEmptyTitle: "Wie kann ich dir heute helfen?",
    agentEmptySub: "Stelle Fragen, steuere Home Assistant, analysiere Code & Logs oder hänge Bilder an.",
    agentImgLimit: "Maximal 4 Bilder pro Nachricht.",
    agentFileLimit: "Maximal 6 Dateien pro Nachricht.",
    agentFileUnsupported: "Nicht unterstützter Dateityp oder Binärdatei übersprungen.",
    agentFileTooLarge: "Datei für den Kontext auf 512 KB gekürzt.",
    agentCopy: "Kopieren",
    agentCopied: "Kopiert!"
  }
};

export const TABS = [
  { id: "dashboard", label: { en: "Dashboard", de: "Dashboard" } },
  { id: "models", label: { en: "Models & Prompts", de: "Modelle & Prompts" } },
  { id: "memory", label: { en: "Memory & Knowledge", de: "Gedächtnis & Wissen" } },
  { id: "voice", label: { en: "Voice & Speakers", de: "Stimme & Sprecher" } },
  { id: "tools", label: { en: "Tools & Agents", de: "Werkzeuge & Agenten" } },
  { id: "system", label: { en: "System & Logs", de: "System & Logs" } }
];

export const SUBTABS = {
  models: [
    { id: "llm", label: { en: "LLM & Connection", de: "LLM & Verbindung" } },
    { id: "prompts", label: { en: "System Prompts", de: "System-Prompts" } }
  ],
  memory: [
    { id: "facts", label: { en: "Facts & Graph", de: "Fakten & Graph" } },
    { id: "diary", label: { en: "Diary & History", de: "Tagebuch & Verlauf" } },
    { id: "settings", label: { en: "Memory Settings", de: "Gedächtnis-Einstellungen" } }
  ],
  voice: [
    { id: "pipeline", label: { en: "Pipeline & STT", de: "Pipeline & STT" } },
    { id: "tts", label: { en: "TTS & Speakers", de: "TTS & Sprecher" } },
    { id: "faces", label: { en: "Camera & Faces", de: "Kamera & Gesichter" } }
  ],
  tools: [
    { id: "builtin", label: { en: "Built-in Tools", de: "Integrierte Werkzeuge" } },
    { id: "mcp", label: { en: "MCP Servers", de: "MCP-Server" } }
  ],
  system: [
    { id: "actions", label: { en: "Maintenance & Backup", de: "Wartung & Backup" } },
    { id: "logs", label: { en: "Live Logs", de: "Live-Logs" } },
    { id: "about", label: { en: "Integration Info", de: "Integrations-Info" } }
  ]
};

export const esc = (s) =>
  String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

export function renderMarkdown(text) {
  const src = String(text || "");
  if (!src) return "";
  const parts = src.split(/(```[\s\S]*?```)/g);
  return parts
    .map((part) => {
      if (part.startsWith("```") && part.endsWith("```") && part.length >= 6) {
        const inner = part.slice(3, -3);
        const nl = inner.indexOf("\n");
        const lang = nl > -1 ? inner.slice(0, nl).trim() : "";
        const code = nl > -1 ? inner.slice(nl + 1) : inner;
        return `<div class="codeblk"><div class="codehead"><span>${esc(lang || "code")}</span><button class="btn ghost sm" type="button" data-copy="${encodeURIComponent(code)}">Copy</button></div><pre><code>${esc(code)}</code></pre></div>`;
      }
      let html = esc(part);
      html = html.replace(/`([^`\n]+)`/g, (_, c) => `<code class="inline">${c}</code>`);
      html = html.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
      html = html.replace(/\*([^*\n]+)\*/g, "<em>$1</em>");
      const paras = html.split(/\n{2,}/).filter((p) => p.trim() !== "");
      if (!paras.length) return "";
      return paras.map((p) => `<p>${p.replace(/\n/g, "<br>")}</p>`).join("");
    })
    .join("");
}

export function formatBytes(bytes) {
  const b = Number(bytes) || 0;
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(1)} MB`;
}

export function readFileAsText(file) {
  return new Promise((resolve, reject) => {
    const ext = (file.name.split(".").pop() || "").toLowerCase();
    const baseName = file.name.toLowerCase();
    const isTextMime = file.type && (
      file.type.startsWith("text/") ||
      file.type.includes("json") ||
      file.type.includes("xml") ||
      file.type.includes("yaml") ||
      file.type.includes("javascript") ||
      file.type.includes("typescript") ||
      file.type.includes("shellscript")
    );
    const isKnownText =
      TEXT_FILE_EXTS.has(ext) ||
      baseName === "dockerfile" ||
      baseName === "makefile" ||
      baseName.startsWith(".env");

    if (!isTextMime && !isKnownText && file.type && !file.type.startsWith("application/octet-stream")) {
      reject(new Error("unsupported"));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error("read_error"));
    reader.onload = () => {
      let text = String(reader.result || "");
      if (text.includes("\u0000")) {
        reject(new Error("binary"));
        return;
      }
      let truncated = false;
      if (text.length > MAX_TEXT_FILE_BYTES) {
        text = text.slice(0, MAX_TEXT_FILE_BYTES);
        truncated = true;
      }
      resolve({
        name: file.name || "file.txt",
        size: file.size || text.length,
        content: text,
        truncated
      });
    };
    reader.readAsText(file);
  });
}

export function isImageFile(file) {
  if (!file) return false;
  if (file.type && file.type.startsWith("image/")) return true;
  const ext = (file.name.split(".").pop() || "").toLowerCase();
  return IMAGE_EXTS.has(ext);
}

export function resizeImageFile(file, maxDim = 1280, quality = 0.85) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Read failed"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image"));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);
        const outType = file.type === "image/png" ? "image/png" : "image/jpeg";
        const dataUrl = canvas.toDataURL(outType, quality);
        const comma = dataUrl.indexOf(",");
        resolve({
          dataUrl,
          base64: comma > -1 ? dataUrl.slice(comma + 1) : dataUrl,
          mime: outType,
          name: file.name || "image.jpg"
        });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export function spark(values, color, fmtVal, emptyText = "None yet.") {
  const v = (values || []).filter((n) => typeof n === "number" && !Number.isNaN(n));
  if (v.length < 2) return `<div class="empty" style="padding:10px 0">${esc(emptyText)}</div>`;
  const W = 240, H = 48, P = 4;
  const min = Math.min(...v), max = Math.max(...v), span = max - min || 1;
  const pts = v.map((n, i) => [
    P + (i / (v.length - 1)) * (W - 2 * P),
    H - P - ((n - min) / span) * (H - 2 * P),
  ]);
  const line = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const area = `${pts[0][0].toFixed(1)},${H} ${line} ${pts.at(-1)[0].toFixed(1)},${H}`;
  const last = pts.at(-1);
  const f = fmtVal || ((n) => String(Math.round(n)));
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(f(v.at(-1)))}">
    <polygon points="${area}" fill="${color}" fill-opacity="0.18"/>
    <polyline points="${line}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
    <circle cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="3.2" fill="${color}"/>
  </svg>`;
}

export function timeAgo(s, lang = "en") {
  if (!s) return "";
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return String(s);
  const sec = Math.max(0, (Date.now() - d.getTime()) / 1000);
  if (sec < 60) return lang === "de" ? "gerade eben" : "just now";
  if (sec < 3600) return lang === "de" ? `vor ${Math.floor(sec / 60)}m` : `${Math.floor(sec / 60)}m ago`;
  if (sec < 86400) return lang === "de" ? `vor ${Math.floor(sec / 3600)}h` : `${Math.floor(sec / 3600)}h ago`;
  return lang === "de" ? `vor ${Math.floor(sec / 86400)}T` : `${Math.floor(sec / 86400)}d ago`;
}

export const short = (s, n = 48) => {
  s = String(s ?? "");
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
};

export const labelFor = (s, k) =>
  s?.labels?.[k] || k.replace(/^ai_/, "").replaceAll("_", " ").replace(/\b\w/g, (c) => c.toUpperCase());

export const fmt = (t, v) => (t === "int" ? Math.round(Number(v)) : Number(v));

export function clean(v) {
  if (Array.isArray(v)) return v.map(clean);
  if (v && typeof v === "object") {
    return Object.keys(v).sort().reduce((o, k) => ((o[k] = clean(v[k])), o), {});
  }
  return v;
}

export const deepEq = (a, b) => JSON.stringify(clean(a)) === JSON.stringify(clean(b));
export const strOf = (v, fb = "") => (typeof v === "string" ? v : fb);
export const arrOf = (v) => (Array.isArray(v) ? v : []);