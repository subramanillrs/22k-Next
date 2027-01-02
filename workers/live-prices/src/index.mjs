const LIVECHENNAI_URL = "https://www.livechennai.com/gold_silverrate.asp";
const GOODRETURNS_URL = "https://www.goodreturns.in/gold-rates/chennai.html";
const MIN_RATE = 5000;
const MAX_RATE = 50000;
const ACTIVE_MAX_CHECK_AGE_MS = 45 * 60 * 1000;
const OFF_WINDOW_MAX_CHECK_AGE_MS = 70 * 60 * 1000;
const MIN_UNCHANGED_KV_WRITE_INTERVAL_MS = 30 * 60 * 1000;
const PROLONGED_OUTAGE_FAILURES = 3;
const MAX_RESPONSE_BYTES = 1_572_864; // 1.5 MiB
const FETCH_TIMEOUT_MS = 9_000;
const FETCH_RETRY_DELAY_MS = 250;
const ALLOWED_EXACT_ORIGINS = new Set([
  "https://subramanillrs.github.io",
]);

function safeCodePoint(num) {
  return Number.isInteger(num) && num >= 0 && num <= 0x10FFFF ? String.fromCodePoint(num) : "";
}

const NAMED_ENTITIES = {
  nbsp: " ",
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
};

function decodeHtml(value) {
  return String(value || "").replace(
    /&(nbsp|amp|lt|gt|quot|apos|#x[\da-f]+|#\d+);/gi,
    (match, entity) => {
      const lower = entity.toLowerCase();
      if (Object.prototype.hasOwnProperty.call(NAMED_ENTITIES, lower)) {
        return NAMED_ENTITIES[lower];
      }
      if (lower.startsWith("#x")) {
        return safeCodePoint(parseInt(lower.slice(2), 16));
      }
      if (lower.startsWith("#")) {
        return safeCodePoint(Number(lower.slice(1)));
      }
      return match;
    }
  );
}

function textFromHtml(html) {
  return decodeHtml(String(html || "").replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, " ")
    .replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
}

function cellsFromRow(row) {
  return [...row.matchAll(/<(?:td|th)\b([^>]*)>([\s\S]*?)<\/(?:td|th)\s*>/gi)].map(match => ({
    text: textFromHtml(match[2]),
    colspan: Math.max(1, Number(match[1].match(/\bcolspan\s*=\s*["']?(\d+)/i)?.[1] || 1)),
  }));
}

function rowsFromTable(table) {
  return [...table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr\s*>/gi)].map(match => cellsFromRow(match[1]));
}

function isValidRate(value) {
  const rate = Number(value);
  return Number.isInteger(rate) && rate >= MIN_RATE && rate <= MAX_RATE;
}

function parseRate(text) {
  const numbers = String(text || "").match(/[\d,]+/g) || [];
  for (const candidate of numbers) {
    const value = Number(candidate.replace(/,/g, ""));
    if (isValidRate(value)) return value;
  }
  return null;
}

export function getMaxCheckAgeMs(now = new Date()) {
  const date = now instanceof Date ? now : new Date(now);
  const hour = date.getUTCHours();
  const minute = date.getUTCMinutes();
  const inActiveWindow = (hour >= 2 && hour <= 6) || (hour >= 10 && hour <= 16);
  if (!inActiveWindow) return OFF_WINDOW_MAX_CHECK_AGE_MS;
  // Allow transition grace at the start of active windows before the first */15 run finishes
  if ((hour === 2 || hour === 10) && minute < 20) return OFF_WINDOW_MAX_CHECK_AGE_MS;
  return ACTIVE_MAX_CHECK_AGE_MS;
}

export function isAllowedOrigin(origin) {
  if (!origin || typeof origin !== "string") return false;
  if (ALLOWED_EXACT_ORIGINS.has(origin)) return true;
  try {
    const parsed = new URL(origin);
    return (
      parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") &&
      parsed.pathname === "/" &&
      !parsed.search &&
      !parsed.hash &&
      parsed.origin === origin
    );
  } catch {
    return false;
  }
}

export function extractLiveChennai(html) {
  const tables = [...String(html || "").matchAll(/<table\b[^>]*>([\s\S]*?)<\/table\s*>/gi)];
  for (const tableMatch of tables) {
    const rows = rowsFromTable(tableMatch[1]);
    if (rows.length < 3) continue;
    const expand = row => row.flatMap(cell => Array(cell.colspan).fill(cell.text.toLowerCase()));
    const expandRaw = row => row.flatMap(cell => Array(cell.colspan).fill(cell.text));
    const top = expand(rows[0]);
    let sub = expand(rows[1]);
    if (top.length > sub.length) sub = [...Array(top.length - sub.length).fill(""), ...sub];
    const is1g = txt => /\b1\s*(?:g|gm|gms|gram|grams)\b|^1\b(?!\d)/i.test(txt.trim());
    const is8g = txt => /\b8\s*(?:g|gm|gms|gram|grams)\b|^8\b(?!\d)/i.test(txt.trim());
    let col22 = -1;
    let col24 = -1;
    let col8g = -1;
    for (let i = 0; i < Math.min(top.length, sub.length); i++) {
      if ((top[i].includes("22") || top[i].includes("standard")) && !top[i].includes("24")) {
        if (is8g(sub[i])) col8g = i;
        else if (is1g(sub[i])) col22 = i;
      } else if ((top[i].includes("24") || top[i].includes("pure")) && !top[i].includes("22") && is1g(sub[i])) {
        col24 = i;
      }
    }
    if (col22 < 0) continue;
    for (const row of rows.slice(2)) {
      const vals = expandRaw(row);
      const rate22 = parseRate(vals[col22]);
      if (!rate22) continue;
      const raw24 = col24 >= 0 ? parseRate(vals[col24]) : null;
      const rate24 = isValidRate(raw24) && raw24 > rate22 ? raw24 : null;
      const raw8g = col8g >= 0 ? Number(String(vals[col8g] || "").replace(/[^\d]/g, "")) : NaN;
      const valid8g = Number.isInteger(raw8g) && raw8g >= 40000 && raw8g <= 500000 && Math.abs(raw8g - rate22 * 8) <= rate22 * 0.05;
      return {
        rate_22k: rate22,
        rate_24k: rate24,
        rate_8g: valid8g ? raw8g : rate22 * 8,
      };
    }
  }

  const pageText = textFromHtml(html);
  const patterns = [
    /Today's?\s+22\s*K\s*(?:Rate|Gold)?[^\d]{0,30}(?:₹|Rs\.?|INR)?\s*([\d,]+)/i,
    /22\s*K(?:arat|orat)?\s*(?:\(1\s*g\)|1\s*gm?|1\s*gram|Gold|Rate)?[^\d]{0,30}(?:₹|Rs\.?|INR)?\s*([\d,]+)/i,
    /22\s*Carat\s+gold\s+rate[^\d]{0,30}(?:₹|Rs\.?|INR)?\s*([\d,]+)/i,
  ];
  for (const pattern of patterns) {
    const match = pageText.match(pattern);
    const rate = match && parseRate(match[1]);
    if (rate) return { rate_22k: rate, rate_24k: null, rate_8g: rate * 8 };
  }
  return null;
}

export function extractGoodReturns(html) {
  const tables = [...String(html || "").matchAll(/<table\b[^>]*>([\s\S]*?)<\/table\s*>/gi)];
  for (const tableMatch of tables) {
    const rows = rowsFromTable(tableMatch[1]);
    if (rows.length < 2) continue;
    const header = rows[0].map(cell => cell.text.toLowerCase());
    const column = header.findIndex(value => value.includes("22") && !value.includes("24") && !value.includes("18"));
    if (column < 0) continue;
    for (const row of rows.slice(1)) {
      const label = (row[0]?.text || "").toLowerCase().replace(/\s+/g, "");
      if (!["1", "1g", "1gm", "1gram"].includes(label)) continue;
      const rate = parseRate(row[column]?.text);
      if (rate) return rate;
    }
  }

  const pageText = textFromHtml(html);
  const patterns = [
    /22\s*K\s+Gold\s*\/\s*g[^\d]{0,30}(?:₹|Rs\.?|INR)?\s*([\d,]+)/i,
    /22\s*(?:K|Carat|Karat)\s*Gold[^\d]{0,50}(?:₹|Rs\.?|INR)?\s*([\d,]+)/i,
  ];
  for (const pattern of patterns) {
    const match = pageText.match(pattern);
    const rate = match && parseRate(match[1]);
    if (rate) return rate;
  }
  return null;
}

function istParts(date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(date);
  return Object.fromEntries(parts.map(part => [part.type, part.value]));
}

function agreementTolerance(rate) {
  return Math.max(200, Math.round(rate * 0.015));
}

function isTransientFetchError(err) {
  if (!err || err.nonRetryable) return false;
  if (err.name === "TimeoutError" || err.name === "AbortError") return true;
  if (err.status >= 500 && err.status < 600) return true;
  if (err instanceof TypeError) return true;
  return false;
}

async function readResponseTextWithCap(response, maxBytes = MAX_RESPONSE_BYTES) {
  const declaredLength = Number(response.headers?.get?.("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    await response.body?.cancel?.().catch(() => {});
    const err = new Error(`Response exceeded ${maxBytes} byte limit`);
    err.nonRetryable = true;
    throw err;
  }

  if (response.body && typeof response.body.getReader === "function") {
    const reader = response.body.getReader();
    const decoder = new TextDecoder("utf-8", { fatal: false });
    const chunks = [];
    let totalBytes = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        totalBytes += value?.byteLength ?? 0;
        if (totalBytes > maxBytes) {
          await reader.cancel().catch(() => {});
          const err = new Error(`Response exceeded ${maxBytes} byte limit`);
          err.nonRetryable = true;
          throw err;
        }
        chunks.push(decoder.decode(value, { stream: true }));
      }
      chunks.push(decoder.decode());
      return chunks.join("");
    } finally {
      reader.releaseLock?.();
    }
  }

  const text = await response.text();
  if (new TextEncoder().encode(text).byteLength > maxBytes) {
    const err = new Error(`Response exceeded ${maxBytes} byte limit`);
    err.nonRetryable = true;
    throw err;
  }
  return text;
}

async function fetchText(url) {
  const maxAttempts = 2;
  let lastError;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await fetch(url, {
        headers: { "User-Agent": "ChennaiGoldRateMonitor/1.0 (+price freshness checker)", "Accept": "text/html" },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (!response.ok) {
        await response.body?.cancel?.().catch(() => {});
        const err = new Error(`Source returned HTTP ${response.status}`);
        err.status = response.status;
        err.nonRetryable = response.status < 500 || response.status >= 600;
        throw err;
      }
      return await readResponseTextWithCap(response, MAX_RESPONSE_BYTES);
    } catch (err) {
      lastError = err;
      if (attempt < maxAttempts && isTransientFetchError(err)) {
        await new Promise(resolve => setTimeout(resolve, FETCH_RETRY_DELAY_MS));
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

export async function runCheck(env, now = new Date()) {
  const key = "latest";
  const previous = await env.LIVE_PRICE_KV.get(key, "json");
  const checkedAt = now.toISOString();
  const p = istParts(now);
  const date = `${p.year}-${p.month}-${p.day}`;
  const time = `${p.hour}:${p.minute}:${p.second}`;

  const results = await Promise.allSettled([
    fetchText(LIVECHENNAI_URL).then(html => extractLiveChennai(html)),
    fetchText(GOODRETURNS_URL).then(html => extractGoodReturns(html)),
  ]);
  if (results[0].status === "rejected") {
    console.error("LiveChennai fetch failed:", results[0].reason?.message || String(results[0].reason));
  }
  if (results[1].status === "rejected") {
    console.error("GoodReturns fetch failed:", results[1].reason?.message || String(results[1].reason));
  }

  const live = results[0].status === "fulfilled" ? results[0].value : null;
  const good = results[1].status === "fulfilled" ? results[1].value : null;
  const sources = {
    livechennai: { source: "LiveChennai", rate_22k: live?.rate_22k ?? null, url: LIVECHENNAI_URL, fetched_at: checkedAt },
    goodreturns: { source: "GoodReturns", rate_22k: good ?? null, url: GOODRETURNS_URL, fetched_at: checkedAt },
  };
  const rates = [live?.rate_22k, good].filter(Number.isFinite);
  const base = previous || {};
  const previousFailures = Number.isInteger(base.consecutive_failures) && base.consecutive_failures >= 0
    ? base.consecutive_failures
    : 0;
  const previousVerifiedAt = base.last_verified_at || base.timestamp || null;

  if (live && good && Math.abs(live.rate_22k - good) <= agreementTolerance(live.rate_22k)) {
    const oldRate = isValidRate(base.rate_22k) ? Number(base.rate_22k) : null;
    const changed = oldRate !== live.rate_22k;
    const result = {
      ...base,
      schema_version: 1,
      verification_status: "confirmed",
      rate_22k: live.rate_22k,
      rate_24k: live.rate_24k || Math.round(live.rate_22k * 24 / 22),
      rate_8g: live.rate_8g || live.rate_22k * 8,
      currency: "INR",
      city: "Chennai",
      purity: "22K",
      date: changed ? date : (base.date || date),
      time: changed ? time : (base.time || time),
      timestamp: checkedAt,
      source_observed_at: checkedAt,
      rate_changed_observed_at: changed ? checkedAt : (base.rate_changed_observed_at || checkedAt),
      last_checked_at: checkedAt,
      last_verified_at: checkedAt,
      consecutive_failures: 0,
      changed,
      previous_rate_22k: changed && oldRate !== null
        ? oldRate
        : (isValidRate(base.previous_rate_22k) ? Number(base.previous_rate_22k) : (oldRate ?? live.rate_22k)),
      change: changed && oldRate !== null
        ? live.rate_22k - oldRate
        : (Number.isFinite(Number(base.change)) ? Number(base.change) : 0),
      sources,
      source_rates: rates,
      sources_agree: true,
      agreement: true,
      source: "LiveChennai + GoodReturns (verified)",
      source_update_times: [checkedAt, checkedAt],
    };
    const prevCheckedMs = Date.parse(base.last_checked_at || "");
    const unchangedConfirmed = !changed &&
      base.verification_status === "confirmed" &&
      base.sources_agree === true &&
      Number.isFinite(prevCheckedMs) &&
      (now.getTime() - prevCheckedMs) >= 0 &&
      (now.getTime() - prevCheckedMs) < MIN_UNCHANGED_KV_WRITE_INTERVAL_MS;
    if (!unchangedConfirmed) {
      await env.LIVE_PRICE_KV.put(key, JSON.stringify(result));
    }
    return result;
  }

  const totalOutage = rates.length === 0;
  const result = {
    ...base,
    schema_version: 1,
    verification_status: totalOutage ? "unavailable" : "pending",
    last_checked_at: checkedAt,
    last_verified_at: previousVerifiedAt,
    consecutive_failures: previousFailures + 1,
    source_observed_at: totalOutage ? (base.source_observed_at || null) : checkedAt,
    sources,
    source_rates: rates,
    sources_agree: false,
    agreement: false,
    warning: totalOutage
      ? "No fresh valid price was available; keeping the last confirmed price."
      : "Source prices differ; keeping the last confirmed price.",
  };
  const prevCheckedMs = Date.parse(base.last_checked_at || "");
  const prevRates = Array.isArray(base.source_rates) ? base.source_rates.join(",") : "";
  const nextRates = rates.join(",");
  const unchangedOutage = previousFailures >= PROLONGED_OUTAGE_FAILURES &&
    base.verification_status === result.verification_status &&
    prevRates === nextRates &&
    Number.isFinite(prevCheckedMs) &&
    (now.getTime() - prevCheckedMs) >= 0 &&
    (now.getTime() - prevCheckedMs) < MIN_UNCHANGED_KV_WRITE_INTERVAL_MS;
  if (!unchangedOutage) {
    await env.LIVE_PRICE_KV.put(key, JSON.stringify(result));
  }
  return result;
}

function buildCorsHeaders(request, { preflight = false } = {}) {
  const origin = request.headers.get("Origin");
  const headers = {
    "Vary": "Origin",
    "X-Content-Type-Options": "nosniff",
  };
  if (origin && isAllowedOrigin(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  if (preflight) {
    headers["Access-Control-Allow-Methods"] = "GET, HEAD, OPTIONS";
    headers["Access-Control-Allow-Headers"] = "Content-Type, Cache-Control, If-None-Match";
    headers["Access-Control-Max-Age"] = "86400";
  } else {
    headers["Access-Control-Expose-Headers"] = "ETag";
  }
  return headers;
}

function jsonResponse(request, data, status = 200, cacheControl = "no-store") {
  const headers = {
    ...buildCorsHeaders(request),
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": cacheControl,
  };
  return new Response(request.method === "HEAD" ? null : JSON.stringify(data), {
    status,
    headers,
  });
}

async function computeEtag(body) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body));
  const bytes = new Uint8Array(digest).slice(0, 16);
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
  return `"${hex}"`;
}

function normalizeEtag(tag) {
  return String(tag || "").trim().replace(/^W\//i, "");
}

function ifNoneMatchMatches(headerValue, etag) {
  if (!headerValue || !etag) return false;
  const target = normalizeEtag(etag);
  return headerValue.split(",").some(part => {
    const token = part.trim();
    return token === "*" || normalizeEtag(token) === target;
  });
}

function buildLiveResponse(request, { body, status, etag, cacheControl }) {
  const baseHeaders = {
    ...buildCorsHeaders(request),
    "ETag": etag,
    "Cache-Control": cacheControl,
  };
  if (ifNoneMatchMatches(request.headers.get("If-None-Match"), etag)) {
    return new Response(null, { status: 304, headers: baseHeaders });
  }
  const byteLength = new TextEncoder().encode(body).byteLength;
  return new Response(request.method === "HEAD" ? null : body, {
    status,
    headers: {
      ...baseHeaders,
      "Content-Type": "application/json; charset=utf-8",
      "Content-Length": String(byteLength),
    },
  });
}

export default {
  async fetch(request, env, ctx) {
    try {
      const url = new URL(request.url);
      if (request.method === "OPTIONS") {
        const origin = request.headers.get("Origin");
        if (origin && !isAllowedOrigin(origin)) {
          return new Response(null, {
            status: 403,
            headers: {
              "Vary": "Origin",
              "X-Content-Type-Options": "nosniff",
              "Cache-Control": "no-store",
            },
          });
        }
        return new Response(null, {
          status: 204,
          headers: buildCorsHeaders(request, { preflight: true }),
        });
      }

      if ((request.method !== "GET" && request.method !== "HEAD") || url.pathname !== "/live") {
        return jsonResponse(request, { error: "Not found" }, 404, "no-store");
      }

      const cache = typeof caches !== "undefined" && caches?.default ? caches.default : null;
      const cacheKey = new Request(`${url.origin}${url.pathname}`, { method: "GET" });

      if (cache) {
        try {
          const cached = await cache.match(cacheKey);
          if (cached) {
            const cachedBody = await cached.text();
            const cachedStatus = cached.status;
            const cachedEtag = cached.headers.get("ETag") || await computeEtag(cachedBody);
            const cachedControl = cached.headers.get("Cache-Control") ||
              (cachedStatus === 200 ? "public, max-age=30, s-maxage=180" : "public, max-age=15, s-maxage=60");
            return buildLiveResponse(request, {
              body: cachedBody,
              status: cachedStatus,
              etag: cachedEtag,
              cacheControl: cachedControl,
            });
          }
        } catch (cacheErr) {
          console.error("Cache read failed:", cacheErr?.message || String(cacheErr));
        }
      }

      let latest;
      try {
        latest = await env.LIVE_PRICE_KV.get("latest", "json");
      } catch (kvErr) {
        console.error("KV read failed:", kvErr?.message || String(kvErr));
        return jsonResponse(request, {
          verification_status: "unavailable",
          error: "Price store temporarily unavailable",
        }, 503, "no-store");
      }

      let payload;
      let status = 200;
      if (!latest || !isValidRate(latest.rate_22k)) {
        payload = { verification_status: "unavailable", error: "No confirmed market rate is available" };
        status = 503;
      } else {
        const nowMs = Date.now();
        const maxCheckAgeMs = getMaxCheckAgeMs(new Date(nowMs));
        const checkedAt = Date.parse(latest.last_checked_at || latest.last_checked || "");
        const ageMs = nowMs - checkedAt;
        const consecutiveFailures = Number.isInteger(latest.consecutive_failures) && latest.consecutive_failures >= 0
          ? latest.consecutive_failures
          : 0;

        if (!Number.isFinite(checkedAt) || ageMs > maxCheckAgeMs || ageMs < -60_000) {
          const prolongedStale = !Number.isFinite(checkedAt) || ageMs > maxCheckAgeMs * 3;
          payload = {
            ...latest,
            verification_status: "unavailable",
            warning: "The source check is stale; showing the last confirmed rate until a new check completes.",
          };
          status = prolongedStale ? 503 : 200;
        } else if (latest.verification_status === "unavailable" && consecutiveFailures >= PROLONGED_OUTAGE_FAILURES) {
          payload = latest;
          status = 503;
        } else {
          payload = latest;
          status = 200;
        }
      }

      const body = JSON.stringify(payload);
      const etag = await computeEtag(body);
      const cacheControl = status === 200
        ? "public, max-age=30, s-maxage=180"
        : "public, max-age=15, s-maxage=60";

      if (cache && (status === 200 || status === 503)) {
        const cacheEntry = new Response(body, {
          status,
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": cacheControl,
            "ETag": etag,
            "X-Content-Type-Options": "nosniff",
          },
        });
        const putPromise = Promise.resolve()
          .then(() => cache.put(cacheKey, cacheEntry))
          .catch(cacheErr => console.error("Cache write failed:", cacheErr?.message || String(cacheErr)));
        if (ctx && typeof ctx.waitUntil === "function") {
          ctx.waitUntil(putPromise);
        } else {
          await putPromise;
        }
      }

      return buildLiveResponse(request, { body, status, etag, cacheControl });
    } catch (err) {
      console.error("Worker fetch failed:", err?.message || String(err));
      return jsonResponse(request, {
        verification_status: "unavailable",
        error: "Internal server error",
      }, 500, "no-store");
    }
  },
  async scheduled(_controller, env) {
    try {
      await runCheck(env);
    } catch (err) {
      console.error("Scheduled live-price check failed:", err?.message || String(err));
      throw err;
    }
  },
};
