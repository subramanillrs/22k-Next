/* Safe local-only backup and calculator preset helpers. */
(function(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.GoldLocalTools = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function() {
  "use strict";

  const MAX_BACKUP_BYTES = 512000;
  const MAX_LOTS = 500;
  const CALC_FIELDS = Object.freeze(["calcMode", "weight", "budget", "making", "gstRate", "flatFee", "oldWeight", "oldPurity"]);
  const CALC_LIMITS = Object.freeze({
    weight: Object.freeze({ min: 0, max: 10000 }),
    budget: Object.freeze({ min: 0, max: 100000000 }),
    making: Object.freeze({ min: 0, max: 100 }),
    gstRate: Object.freeze({ min: 0, max: 100 }),
    flatFee: Object.freeze({ min: 0, max: 100000 }),
    oldWeight: Object.freeze({ min: 0, max: 10000 })
  });
  const STRICT_NUMBER_RE = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i;
  const CSV_FORMULA_RE = /^(?:[=+\-@\t\r]|\s+[=+\-@])/;

  function todayISTDateStr() {
    try {
      if (typeof Intl !== "undefined" && Intl.DateTimeFormat) {
        const parts = new Intl.DateTimeFormat("en-CA", {
          timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit"
        }).formatToParts(new Date());
        const values = {};
        parts.forEach(part => { values[part.type] = part.value; });
        if (/^\d{4}$/.test(values.year) && /^\d{2}$/.test(values.month) && /^\d{2}$/.test(values.day)) {
          return `${values.year}-${values.month}-${values.day}`;
        }
      }
    } catch (_) {}
    return new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
  }

  function isCalendarDate(value) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ""));
    if (!match) return false;
    const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
    if (year < 1900 || month < 1 || month > 12 || day < 1 || day > 31) return false;
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  }

  function validDate(value, maxDate) {
    const str = String(value || "");
    if (!isCalendarDate(str)) return false;
    const limit = maxDate === null
      ? null
      : (typeof maxDate === "string" && isCalendarDate(maxDate) ? maxDate : todayISTDateStr());
    if (limit && str > limit) return false;
    return true;
  }

  function parseStrictNumber(value) {
    if (typeof value === "number") return Number.isFinite(value) ? (value === 0 ? 0 : value) : null;
    if (typeof value !== "string") return null;
    const trimmed = value.trim();
    if (!trimmed || !STRICT_NUMBER_RE.test(trimmed)) return null;
    const num = Number(trimmed);
    if (!Number.isFinite(num)) return null;
    return num === 0 ? 0 : num;
  }

  function utf8ByteLength(text) {
    const str = String(text == null ? "" : text);
    if (typeof TextEncoder !== "undefined") {
      return new TextEncoder().encode(str).length;
    }
    if (typeof Buffer !== "undefined" && typeof Buffer.byteLength === "function") {
      return Buffer.byteLength(str, "utf8");
    }
    let bytes = 0;
    for (let i = 0; i < str.length; i++) {
      const code = str.charCodeAt(i);
      if (code < 0x80) bytes += 1;
      else if (code < 0x800) bytes += 2;
      else if (code >= 0xd800 && code <= 0xdbff && i + 1 < str.length) {
        const next = str.charCodeAt(i + 1);
        if (next >= 0xdc00 && next <= 0xdfff) { bytes += 4; i += 1; }
        else bytes += 3;
      } else bytes += 3;
    }
    return bytes;
  }

  function cleanLot(lot, maxDate) {
    if (!lot || typeof lot !== "object") return null;
    const weight = parseStrictNumber(lot.weight);
    const rate = parseStrictNumber(lot.rate);
    const effectiveMax = maxDate === null || typeof maxDate === "string" ? maxDate : undefined;
    if (!validDate(lot.date, effectiveMax) || weight === null || weight <= 0 || weight > 10000 || rate === null || rate <= 0 || rate > 10000000) return null;
    const note = String(lot.note || "Purchase lot").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 80) || "Purchase lot";
    const createdAt = typeof lot.createdAt === "string" && Number.isFinite(Date.parse(lot.createdAt)) ? lot.createdAt : new Date().toISOString();
    return {
      id: String(lot.id || "").replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 64) || makeId(),
      date: String(lot.date),
      weight,
      rate,
      note,
      createdAt
    };
  }

  function makeId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function fingerprint(lot) {
    return JSON.stringify([String(lot.date), Number(lot.weight), Number(lot.rate), String(lot.note || "")]);
  }

  function parsePortfolioBackup(rawText, fileSize, maxDate) {
    if (rawText == null || (typeof rawText !== "string" && typeof rawText !== "number")) {
      throw new Error("This backup is not valid JSON");
    }
    const text = String(rawText);
    const actualBytes = utf8ByteLength(text);
    if (actualBytes > MAX_BACKUP_BYTES || (fileSize !== undefined && Number(fileSize) > MAX_BACKUP_BYTES)) {
      throw new Error("Backup is too large (maximum 500 KB)");
    }
    const cleanText = text.charCodeAt(0) === 0xFEFF ? text.slice(1) : text;
    let parsed;
    try { parsed = JSON.parse(cleanText); } catch (_) { throw new Error("This backup is not valid JSON"); }
    let source;
    if (Array.isArray(parsed)) source = parsed;
    else if (parsed && parsed.version === 1 && ["22k-next-portfolio", "22k-pro-portfolio"].includes(parsed.format)) source = parsed.lots;
    if (!Array.isArray(source) || source.length > MAX_LOTS) throw new Error("This is not a supported portfolio backup (up to 500 lots)");
    const lots = source.map(item => cleanLot(item, maxDate)).filter(Boolean);
    if (!lots.length) throw new Error("No valid purchase lots found in this backup");
    return { lots, skippedCount: source.length - lots.length };
  }

  function mergePortfolioLots(existing, incoming, maxDate) {
    const lots = (Array.isArray(existing) ? existing : []).map(item => cleanLot(item, maxDate)).filter(Boolean);
    const known = new Set(lots.map(fingerprint));
    let addedCount = 0;
    (Array.isArray(incoming) ? incoming : []).forEach(item => {
      const lot = cleanLot(item, maxDate);
      if (!lot) return;
      const key = fingerprint(lot);
      if (known.has(key)) return;
      if (lots.length >= MAX_LOTS) throw new Error("Portfolio limit reached (500 lots). Export a backup before adding more.");
      known.add(key);
      lots.push(lot);
      addedCount += 1;
    });
    return { lots, addedCount };
  }

  function normalizeCalculatorPresets(value) {
    if (!Array.isArray(value)) return [];
    return value.slice(0, 30).map(item => {
      if (!item || typeof item.name !== "string" || !item.values || typeof item.values !== "object") return null;
      const name = item.name.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 32);
      if (!name) return null;
      const values = {};
      CALC_FIELDS.forEach(key => {
        const raw = item.values[key];
        if (raw === undefined || raw === null) return;
        if (key === "calcMode") {
          if (typeof raw !== "string") return;
          const mode = raw.trim().slice(0, 32);
          if (!mode) return;
          values.calcMode = ["value", "grams"].includes(mode) ? mode : "value";
          return;
        }
        if (key === "oldPurity") {
          if (typeof raw !== "string" && typeof raw !== "number") return;
          const purity = String(raw).trim().slice(0, 32);
          if (!purity) return;
          values.oldPurity = ["18", "20", "22", "24"].includes(purity) ? purity : "22";
          return;
        }
        const bounds = CALC_LIMITS[key];
        const num = parseStrictNumber(raw);
        if (num === null || num < bounds.min) return;
        if (typeof raw === "string" && raw.trim().startsWith("-") && bounds.min >= 0) return;
        const clamped = Math.min(bounds.max, num);
        values[key] = String(clamped === 0 ? 0 : clamped).slice(0, 32);
      });
      return { name, values };
    }).filter(Boolean);
  }

  function safeCsvCell(value) {
    if (value == null) return '""';
    if (typeof value === "number") {
      if (!Number.isFinite(value)) return '""';
      return `"${value === 0 ? "0" : String(value)}"`;
    }
    let str = String(value);
    if (CSV_FORMULA_RE.test(str)) {
      str = "'" + str;
    }
    return `"${str.replace(/"/g, '""')}"`;
  }

  function buildCsv(rows) {
    if (!Array.isArray(rows)) return "\uFEFF";
    const lines = rows.map(row => (Array.isArray(row) ? row : [row]).map(safeCsvCell).join(","));
    return "\uFEFF" + lines.join("\r\n");
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, ch => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[ch]);
  }

  return {
    MAX_BACKUP_BYTES,
    MAX_LOTS,
    CALC_FIELDS,
    CALC_LIMITS,
    todayISTDateStr,
    validDate,
    cleanLot,
    safeCsvCell,
    buildCsv,
    parsePortfolioBackup,
    mergePortfolioLots,
    normalizeCalculatorPresets,
    escapeHtml
  };
});
