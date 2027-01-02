import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import worker, { extractGoodReturns, extractLiveChennai, runCheck } from "../workers/live-prices/src/index.mjs";

const liveChennai = `
  <table><tr><th rowspan="2">Date</th><th colspan="2">Pure Gold (24 k)</th><th colspan="2">Standard Gold (22 K)</th></tr>
  <tr><th>1 Gm</th><th>8 Gm</th><th>1 Gm</th><th>8 Gm</th></tr>
  <tr><td>18 Oct</td><td>15,100</td><td>120,800</td><td>13,880</td><td>111,040</td></tr></table>`;
const goodReturns = `
  <table><tr><th>Gram</th><th>24K</th><th>22K</th><th>18K</th></tr>
  <tr><td>1</td><td>15,100</td><td>13,880</td><td>11,340</td></tr></table>`;

assert.deepEqual(extractLiveChennai(liveChennai), { rate_22k: 13880, rate_24k: 15100, rate_8g: 111040 });
assert.equal(extractGoodReturns(goodReturns), 13880);
assert.equal(extractGoodReturns(`<table><tr><th>Gram</th><th>22K</th></tr><tr><td>8</td><td>110000</td></tr></table>`), null);

const workerConfig = await readFile(new URL("../workers/live-prices/wrangler.jsonc", import.meta.url), "utf8");
assert.match(workerConfig, /"\*\/15 2-6 \* \* \*"/);
assert.match(workerConfig, /"\*\/15 10-16 \* \* \*"/);
assert.match(workerConfig, /"0 0,1,7-9,17-23 \* \* \*"/);
const scheduledChecksPerDay = 12 * 60 / 15 + 12;
assert.equal(scheduledChecksPerDay, 60);
assert.ok(scheduledChecksPerDay < 100, "scheduled KV writes must stay well below Cloudflare Free daily allowance");
const visibleClientReadsPerDay = 12 * 60 + 12 * 60 / 15;
assert.equal(visibleClientReadsPerDay, 768);
assert.ok(64 * visibleClientReadsPerDay + scheduledChecksPerDay < 50_000, "the documented 64-client target must stay below half of the Free read allowance");
const indexHtml = await readFile(new URL("../index.html", import.meta.url), "utf8");
assert.ok(indexHtml.indexOf("live-price-config.js") < indexHtml.indexOf("js/app.js"), "Worker URL config loads before app logic");
const appJs = await readFile(new URL("../js/app.js", import.meta.url), "utf8");
assert.match(appJs, /LIVE_ACTIVE_POLL_INTERVAL_MS = 60_000/);
assert.match(appJs, /LIVE_IDLE_POLL_INTERVAL_MS = 15 \* 60_000/);
assert.match(appJs, /timeZone: "Asia\/Kolkata"/);
assert.match(appJs, /priceFreshnessNote/);
assert.match(appJs, /Previous close · market rate dated/);
assert.match(appJs, /Showing the last confirmed rate dated/);
assert.match(indexHtml, /id="priceFreshnessNote" role="status" aria-live="polite"/);
const appCss = await readFile(new URL("../css/app.css", import.meta.url), "utf8");
assert.match(appCss, /\.tab-btn\s*\{[^}]*min-width:\s*0;[^}]*flex:\s*1 1 0;/s, "mobile dock items must be allowed to shrink evenly");
assert.match(appCss, /\.tab-btn::before\s*\{\s*pointer-events:\s*none;/, "selection decoration must not intercept mobile taps");
const navTargets = [...indexHtml.matchAll(/<button class="tab-btn[^\"]*" data-tab="([^"]+)"[^>]*aria-controls="([^"]+)"/g)];
assert.equal(navTargets.length, 4, "all four primary tabs must remain available");
for (const [, tab, panel] of navTargets) {
  assert.equal(panel, `view-${tab}`, `the ${tab} tab must point to its corresponding panel`);
  assert.match(indexHtml, new RegExp(`<section class="view-page(?: active)?" id="${panel}"`), `${tab} panel must exist`);
}
const workflow = await readFile(new URL("../.github/workflows/main.yml", import.meta.url), "utf8");
assert.match(workflow, /cron: "\*\/5 2-6 \* \* \*"/, "GitHub's five-minute pipeline remains as fallback");

const writes = new Map();
let putCount = 0;
const env = { LIVE_PRICE_KV: {
  async get(key) { return writes.has(key) ? JSON.parse(writes.get(key)) : null; },
  async put(key, value) { putCount += 1; writes.set(key, value); },
} };
const originalFetch = globalThis.fetch;
globalThis.fetch = async url => ({
  ok: true,
  status: 200,
  async text() { return String(url).includes("livechennai") ? liveChennai : goodReturns; },
});
try {
  const confirmed = await runCheck(env, new Date("2026-10-18T06:00:00.000Z"));
  assert.equal(confirmed.verification_status, "confirmed");
  assert.equal(confirmed.rate_22k, 13880);
  assert.equal(confirmed.rate_8g, 111040);
  assert.equal(putCount, 1);

  globalThis.fetch = async url => ({
    ok: true, status: 200,
    async text() { return String(url).includes("livechennai") ? liveChennai.replace("13,880", "14,100") : goodReturns.replace("13,880", "14,100"); },
  });
  const changed = await runCheck(env, new Date("2026-10-18T06:01:00.000Z"));
  assert.equal(changed.verification_status, "confirmed");
  assert.equal(changed.rate_22k, 14100);
  assert.equal(changed.change, 220);
  assert.equal(changed.previous_rate_22k, 13880);
  assert.equal(putCount, 2);

  const stable = await runCheck(env, new Date("2026-10-18T06:02:00.000Z"));
  assert.equal(stable.changed, false);
  assert.equal(stable.change, 220, "the last fix delta remains visible between polling runs");
  assert.equal(stable.previous_rate_22k, 13880);
  assert.equal(putCount, 2, "unchanged confirmed check within 30 minutes must skip redundant KV write");

  const heartbeat = await runCheck(env, new Date("2026-10-18T06:32:00.000Z"));
  assert.equal(heartbeat.changed, false);
  assert.equal(putCount, 3, "unchanged confirmed check after 30 minutes must write heartbeat to KV");

  globalThis.fetch = async url => ({
    ok: true, status: 200,
    async text() { return String(url).includes("livechennai") ? liveChennai.replace("13,880", "14,500") : goodReturns.replace("13,880", "14,100"); },
  });
  const pending = await runCheck(env, new Date("2026-10-18T06:03:00.000Z"));
  assert.equal(pending.verification_status, "pending");
  assert.equal(pending.rate_22k, 14100, "unverified source changes must not replace the last confirmed rate");

  globalThis.fetch = async () => ({ ok: false, status: 503, async text() { return "temporarily unavailable"; } });
  const unavailable = await runCheck(env, new Date("2026-10-18T06:04:00.000Z"));
  assert.equal(unavailable.verification_status, "unavailable");
  assert.equal(unavailable.rate_22k, 14100, "source outages must retain the last confirmed rate");
  const putsAtOutage2 = putCount;
  await runCheck(env, new Date("2026-10-18T06:05:00.000Z")); // consecutive_failures = 3 (writes)
  assert.equal(putCount, putsAtOutage2 + 1);
  await runCheck(env, new Date("2026-10-18T06:06:00.000Z")); // prolonged & unchanged within 30m (skips)
  assert.equal(putCount, putsAtOutage2 + 1, "prolonged unchanged outage within 30m must skip KV write");
} finally {
  globalThis.fetch = originalFetch;
}

const request = new Request("https://worker.example/live");
writes.set("latest", JSON.stringify({
  rate_22k: 14100,
  verification_status: "confirmed",
  last_checked_at: new Date().toISOString(),
}));
const freshResponse = await worker.fetch(request, env);
assert.equal(freshResponse.status, 200);
assert.equal((await freshResponse.json()).verification_status, "confirmed");

writes.set("latest", JSON.stringify({
  rate_22k: 14100,
  verification_status: "confirmed",
  last_checked_at: new Date(Date.now() - 75 * 60_000).toISOString(),
  last_verified_at: new Date(Date.now() - 75 * 60_000).toISOString(),
}));
const staleResponse = await worker.fetch(request, env);
const stalePayload = await staleResponse.json();
assert.ok(staleResponse.status === 200 || staleResponse.status === 503);
assert.equal(stalePayload.verification_status, "unavailable");
assert.equal(stalePayload.rate_22k, 14100, "stale checks must preserve the last confirmed rate without claiming freshness");

writes.set("latest", JSON.stringify({ rate_22k: 1, last_checked_at: new Date().toISOString() }));
assert.equal((await worker.fetch(request, env)).status, 503, "invalid cached values must not be served as a market quote");

console.log("Live price Worker parser and confirmation tests passed.");
