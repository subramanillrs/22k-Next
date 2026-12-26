/**
 * ============================================================================
 * CHENNAI 22K GOLD NEXT: QUANTITATIVE RISK & INTERACTIVE CHART MODULE
 * Monotone Splines, Session Candles, Crosshairs, Moving Averages & RSI
 * ============================================================================
 */

(function(root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.QuantRisk = factory();
  }
})(typeof self !== "undefined" ? self : this, function() {
  "use strict";

  function themeToken(name, fallback) {
    try {
      if (typeof document === "undefined" || !document.documentElement) return fallback;
      return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
    } catch (_) {
      return fallback;
    }
  }

  const PLOT_MARGINS = Object.freeze({ L: 52, R: 14, T: 22, B: 24 });
  const DAY_HALF_AM_START_HOUR = 6;
  const DAY_HALF_SPLIT_HOUR = 14;

  function toPositiveFinite(val) {
    if (val === null || val === undefined || val === "" || typeof val === "boolean") return null;
    const n = Number(val);
    return Number.isFinite(n) && n > 0 ? n : null;
  }

  function cleanPrices(prices) {
    if (!Array.isArray(prices)) return [];
    const out = [];
    for (let i = 0; i < prices.length; i++) {
      const v = toPositiveFinite(prices[i]);
      if (v !== null) out.push(v);
    }
    return out;
  }

  function normalizePoint(p) {
    if (!p) return null;
    const rx = Array.isArray(p) ? p[0] : p.x;
    const ry = Array.isArray(p) ? p[1] : p.y;
    if (rx === null || rx === undefined || rx === "" || typeof rx === "boolean") return null;
    if (ry === null || ry === undefined || ry === "" || typeof ry === "boolean") return null;
    const x = Number(rx);
    const y = Number(ry);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    return { x, y };
  }

  function parseTimeInfo(row) {
    let hour = null;
    let seconds = null;
    let tsDate = "";
    let epochMs = NaN;

    if (row && typeof row.time === "string") {
      const m = row.time.trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?/);
      if (m) {
        const hh = parseInt(m[1], 10);
        const mm = parseInt(m[2], 10);
        const ss = m[3] ? parseInt(m[3], 10) : 0;
        if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59 && ss >= 0 && ss <= 59) {
          hour = hh;
          seconds = hh * 3600 + mm * 60 + ss;
        }
      }
    }
    if (row && typeof row.timestamp === "string" && row.timestamp.trim()) {
      const ts = row.timestamp.trim();
      const parsedMs = Date.parse(ts);
      if (Number.isFinite(parsedMs)) epochMs = parsedMs;

      const istMatch = ts.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?\+05:30$/);
      if (istMatch) {
        tsDate = istMatch[1];
        if (hour === null) {
          const hh = parseInt(istMatch[2], 10);
          const mm = parseInt(istMatch[3], 10);
          const ss = istMatch[4] ? parseInt(istMatch[4], 10) : 0;
          if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59 && ss >= 0 && ss <= 59) {
            hour = hh;
            seconds = hh * 3600 + mm * 60 + ss;
          }
        }
      } else if (Number.isFinite(parsedMs)) {
        const istDate = new Date(parsedMs + 5.5 * 3600 * 1000);
        tsDate = istDate.toISOString().slice(0, 10);
        if (hour === null) {
          const hh = istDate.getUTCHours();
          const mm = istDate.getUTCMinutes();
          const ss = istDate.getUTCSeconds();
          hour = hh;
          seconds = hh * 3600 + mm * 60 + ss;
        }
      }
    }
    return { hour, seconds, tsDate, epochMs };
  }

  /**
   * Classifies IST market session matching update_gold.py session_for_time():
   * - Explicit "AM" / "PM" labels are honored (never reclassifying overnight PM as AM).
   * - Unlabeled rows use 06:00-13:59 IST -> "AM", 14:00-23:59 and 00:00-05:59 IST -> "PM".
   */
  function classifySession(row, timeInfo) {
    const raw = row && typeof row.session === "string" ? row.session.trim().toUpperCase() : "";
    if (raw === "AM" || raw === "PM") return raw;
    if (timeInfo && timeInfo.hour !== null) {
      return timeInfo.hour >= DAY_HALF_AM_START_HOUR && timeInfo.hour < DAY_HALF_SPLIT_HOUR ? "AM" : "PM";
    }
    return "";
  }

  /**
   * Aggregates valid intraday rows into daily session OHLC candlestick bars.
   * Uses earliest AM fix as open (or first chronological row) and latest closing
   * PM fix as close (or latest chronological row so 2 AM fixes and legacy pre-morning
   * 00:00-05:59 PM rows never misstate the candle direction). Supports v51
   * `overnight_carryover: true` / `effective_date` / `observed_date` PM rows.
   */
  function aggregateSessionBars(validRows) {
    const dayMap = new Map();
    for (let i = 0; i < validRows.length; i++) {
      const item = validRows[i];
      const r = item.row;
      const rawDate = r.date !== null && r.date !== undefined ? String(r.date).trim() : "";
      const effDate = typeof r.effective_date === "string" ? r.effective_date.trim() : "";
      const dateStr = rawDate || effDate;
      const hasDate = dateStr !== "";
      const key = hasDate ? dateStr : `__idx_${item.origIdx}`;
      if (!dayMap.has(key)) dayMap.set(key, { key, date: dateStr, entries: [] });
      const timeInfo = parseTimeInfo(r);
      const session = classifySession(r, timeInfo);
      const observedDate = typeof r.observed_date === "string" ? r.observed_date.trim() : timeInfo.tsDate;
      const isCarryover = Boolean(
        r.overnight_carryover === true ||
        (hasDate && observedDate && observedDate > dateStr && timeInfo.hour !== null && timeInfo.hour < DAY_HALF_AM_START_HOUR)
      );
      const isPreMorningOvernight = !isCarryover && session === "PM" && timeInfo.hour !== null && timeInfo.hour < DAY_HALF_AM_START_HOUR;
      const sortSeconds = timeInfo.seconds !== null ? (isCarryover ? timeInfo.seconds + 86400 : timeInfo.seconds) : null;
      dayMap.get(key).entries.push({
        row: r,
        val: item.val,
        origIdx: item.origIdx,
        session,
        isCarryover,
        isPreMorningOvernight,
        sortSeconds,
        epochMs: timeInfo.epochMs
      });
    }

    const grouped = Array.from(dayMap.values());
    grouped.sort((a, b) => {
      if (a.date && b.date && a.date !== b.date) return a.date < b.date ? -1 : 1;
      if (a.key === b.key) return 0;
      if (a.key.startsWith("__idx_") && b.key.startsWith("__idx_")) {
        return Number(a.key.slice(6)) - Number(b.key.slice(6));
      }
      return a.key < b.key ? -1 : 1;
    });

    return grouped.map(day => {
      const entries = day.entries.slice().sort((a, b) => {
        if (Number.isFinite(a.epochMs) && Number.isFinite(b.epochMs) && a.epochMs !== b.epochMs) {
          return a.epochMs - b.epochMs;
        }
        if (a.sortSeconds !== null && b.sortSeconds !== null && a.sortSeconds !== b.sortSeconds) {
          return a.sortSeconds - b.sortSeconds;
        }
        return a.origIdx - b.origIdx;
      });

      const hasDaytime = entries.some(e => !e.isPreMorningOvernight);
      const barEntries = hasDaytime ? entries.filter(e => !e.isPreMorningOvernight) : entries;

      let amEntry = null;
      let closingPmEntry = null;
      let dayHigh = -Infinity;
      let dayLow = Infinity;
      const rates = [];

      for (let i = 0; i < barEntries.length; i++) {
        const e = barEntries[i];
        rates.push(e.val);
        if (e.val > dayHigh) dayHigh = e.val;
        if (e.val < dayLow) dayLow = e.val;
        if (e.session === "AM") {
          if (amEntry === null) amEntry = e;
        } else if (e.session === "PM" && !e.isPreMorningOvernight) {
          closingPmEntry = e;
        }
      }

      const openEntry = amEntry || barEntries[0];
      const closeEntry = closingPmEntry || barEntries[barEntries.length - 1];

      return {
        date: day.date,
        am: amEntry ? amEntry.val : null,
        pm: closingPmEntry ? closingPmEntry.val : null,
        open: openEntry.val,
        close: closeEntry.val,
        high: dayHigh,
        low: dayLow,
        rates,
        row: closeEntry.row,
        count: entries.length
      };
    });
  }

  /**
   * Computes Simple Moving Average (SMA)
   */
  function computeSMA(prices, period) {
    const p = Math.floor(Number(period));
    if (!Number.isFinite(p) || p < 1) return null;
    const valid = cleanPrices(prices);
    if (valid.length < p) return null;
    let sum = 0;
    for (let i = valid.length - p; i < valid.length; i++) {
      sum += valid[i];
    }
    const sma = sum / p;
    return Number.isFinite(sma) ? Number(sma.toFixed(2)) : null;
  }

  /**
   * Computes Exponential Moving Average (EMA)
   */
  function computeEMA(prices, period) {
    const p = Math.floor(Number(period));
    if (!Number.isFinite(p) || p < 1) return null;
    const valid = cleanPrices(prices);
    if (valid.length < p) return null;
    const k = 2 / (p + 1);
    let ema = 0;
    for (let i = 0; i < p; i++) ema += valid[i];
    ema /= p;
    for (let i = p; i < valid.length; i++) {
      ema = valid[i] * k + ema * (1 - k);
    }
    return Number.isFinite(ema) ? Number(ema.toFixed(2)) : null;
  }

  /**
   * Computes Relative Strength Index (RSI 14) with Wilder smoothing.
   * Flat/constant series cleanly return neutral 50 (not 100).
   */
  function computeRSI(prices, period = 14) {
    const p = Math.floor(Number(period));
    if (!Number.isFinite(p) || p < 1) return 50;
    const valid = cleanPrices(prices);
    if (valid.length < p + 1) return 50;

    let gains = 0;
    let losses = 0;

    for (let i = 1; i <= p; i++) {
      const diff = valid[i] - valid[i - 1];
      if (diff > 0) gains += diff;
      else if (diff < 0) losses += -diff;
    }

    let avgGain = gains / p;
    let avgLoss = losses / p;

    for (let i = p + 1; i < valid.length; i++) {
      const diff = valid[i] - valid[i - 1];
      const gain = diff > 0 ? diff : 0;
      const loss = diff < 0 ? -diff : 0;
      avgGain = (avgGain * (p - 1) + gain) / p;
      avgLoss = (avgLoss * (p - 1) + loss) / p;
    }

    if (avgGain === 0 && avgLoss === 0) return 50;
    if (avgLoss === 0) return 100;
    if (avgGain === 0) return 0;
    const rs = avgGain / avgLoss;
    const rsi = 100 - (100 / (1 + rs));
    return Number.isFinite(rsi) ? Number(rsi.toFixed(1)) : 50;
  }

  /**
   * Computes Fritsch-Carlson monotone cubic Hermite Bezier segments.
   * Accepts [{x, y}] or [[x, y]] coordinates and guarantees monotonicity without overshoot.
   */
  function computeMonotonePoints(pts) {
    if (!Array.isArray(pts) || pts.length < 2) return null;
    const clean = [];
    for (let i = 0; i < pts.length; i++) {
      const np = normalizePoint(pts[i]);
      if (np) clean.push(np);
    }
    const n = clean.length;
    if (n < 2) return null;
    if (n === 2) {
      return {
        start: clean[0],
        segments: [{
          cp1x: clean[0].x,
          cp1y: clean[0].y,
          cp2x: clean[1].x,
          cp2y: clean[1].y,
          x: clean[1].x,
          y: clean[1].y,
          linear: true
        }]
      };
    }

    const dx = new Float64Array(n - 1);
    const m = new Float64Array(n - 1);
    for (let i = 0; i < n - 1; i++) {
      dx[i] = clean[i + 1].x - clean[i].x;
      m[i] = Math.abs(dx[i]) > 1e-9 ? (clean[i + 1].y - clean[i].y) / dx[i] : 0;
    }

    const d = new Float64Array(n);
    d[0] = m[0];
    d[n - 1] = m[n - 2];
    for (let i = 1; i < n - 1; i++) {
      if (m[i - 1] * m[i] <= 0) {
        d[i] = 0;
      } else {
        d[i] = (m[i - 1] + m[i]) / 2;
      }
    }

    for (let i = 0; i < n - 1; i++) {
      if (Math.abs(m[i]) < 1e-9) {
        d[i] = 0;
        d[i + 1] = 0;
      } else {
        const alpha = d[i] / m[i];
        const beta = d[i + 1] / m[i];
        const dist = alpha * alpha + beta * beta;
        if (dist > 9) {
          const tau = 3 / Math.sqrt(dist);
          d[i] = tau * alpha * m[i];
          d[i + 1] = tau * beta * m[i];
        }
      }
    }

    const segments = [];
    for (let i = 0; i < n - 1; i++) {
      if (Math.abs(dx[i]) <= 1e-9) {
        segments.push({
          cp1x: clean[i].x,
          cp1y: clean[i].y,
          cp2x: clean[i + 1].x,
          cp2y: clean[i + 1].y,
          x: clean[i + 1].x,
          y: clean[i + 1].y,
          linear: true
        });
      } else {
        const h = dx[i] / 3;
        segments.push({
          cp1x: clean[i].x + h,
          cp1y: clean[i].y + d[i] * h,
          cp2x: clean[i + 1].x - h,
          cp2y: clean[i + 1].y - d[i + 1] * h,
          x: clean[i + 1].x,
          y: clean[i + 1].y,
          linear: false
        });
      }
    }

    return { start: clean[0], segments };
  }

  /**
   * Builds an SVG path string using Fritsch-Carlson monotone cubic Hermite interpolation.
   */
  function drawMonotoneSvgPath(pts, decimals = 1) {
    const mono = computeMonotonePoints(pts);
    if (!mono) return "";
    const dp = Number.isInteger(decimals) && decimals >= 0 ? decimals : 1;
    const fmt = v => Number(v).toFixed(dp);
    let d = `M ${fmt(mono.start.x)},${fmt(mono.start.y)}`;
    for (let i = 0; i < mono.segments.length; i++) {
      const s = mono.segments[i];
      if (s.linear) {
        d += ` L ${fmt(s.x)},${fmt(s.y)}`;
      } else {
        d += ` C ${fmt(s.cp1x)},${fmt(s.cp1y)} ${fmt(s.cp2x)},${fmt(s.cp2y)} ${fmt(s.x)},${fmt(s.y)}`;
      }
    }
    return d;
  }

  /**
   * Monotone Cubic Hermite Spline calculation for Canvas 2D contexts.
   * Guarantees monotonicity without overshoot.
   */
  function drawSpline(ctx, pts) {
    if (!ctx) return;
    const mono = computeMonotonePoints(pts);
    if (!mono) return;
    ctx.beginPath();
    ctx.moveTo(mono.start.x, mono.start.y);
    for (let i = 0; i < mono.segments.length; i++) {
      const s = mono.segments[i];
      if (s.linear) {
        ctx.lineTo(s.x, s.y);
      } else {
        ctx.bezierCurveTo(s.cp1x, s.cp1y, s.cp2x, s.cp2y, s.x, s.y);
      }
    }
  }

  /**
   * Full Interactive Spline & Candlestick Chart Renderer
   */
  function drawInteractiveChart(canvas, data, options) {
    if (!canvas || !canvas.parentElement || !Array.isArray(data) || data.length < 2) return null;

    const validRows = [];
    for (let i = 0; i < data.length; i++) {
      const row = data[i];
      if (!row || typeof row !== "object") continue;
      const val = toPositiveFinite(row.rate_22k);
      if (val !== null) validRows.push({ row, val, origIdx: i });
    }
    if (validRows.length < 2) return null;

    options = options || {};
    const width = canvas.parentElement.clientWidth || 600;
    const height = canvas.parentElement.clientHeight || 240;
    const rawDpr = typeof window !== "undefined" ? Number(window.devicePixelRatio) : NaN;
    const dpr = Math.min(3, Math.max(1, Number.isFinite(rawDpr) && rawDpr > 0 ? rawDpr : 1.5));

    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const isNight = !!options.isNight;
    const mode = options.mode || "spline";
    const scrubIndex = Number.isInteger(options.scrubIndex) ? options.scrubIndex : -1;

    const colorPrimary = themeToken("--chart-line", isNight ? "#ecc35e" : "#865c1e");
    const colorLineGlow = themeToken("--chart-line-glow", isNight ? "rgba(236, 195, 94, 0.24)" : "rgba(134, 92, 30, 0.22)");
    const colorFillStrong = themeToken("--chart-fill-strong", isNight ? "rgba(236, 195, 94, 0.20)" : "rgba(134, 92, 30, 0.18)");
    const colorFillSoft = themeToken("--chart-fill-soft", isNight ? "rgba(236, 195, 94, 0.04)" : "rgba(134, 92, 30, 0.04)");
    const colorGrid = themeToken("--chart-grid", isNight ? "rgba(251, 246, 235, 0.10)" : "rgba(62, 48, 28, 0.11)");
    const colorReference = themeToken("--chart-reference", isNight ? "rgba(236, 195, 94, 0.28)" : "rgba(134, 92, 30, 0.30)");
    const colorTextTertiary = themeToken("--chart-label", isNight ? "#bfb4a0" : "#5f5548");

    const values = validRows.map(v => v.val);
    let min0 = Infinity;
    let max0 = -Infinity;
    for (let i = 0; i < values.length; i++) {
      if (values[i] < min0) min0 = values[i];
      if (values[i] > max0) max0 = values[i];
    }
    const pad = Math.max(40, (max0 - min0) * 0.16);
    const min = min0 - pad;
    const max = max0 + pad;

    const { L, R, T, B } = PLOT_MARGINS;
    const plotW = width - L - R;
    const plotH = height - T - B;

    const py = val => T + (1 - ((val - min) / (max - min))) * plotH;
    const points = values.map((val, i) => ({
      x: L + (i / (values.length - 1)) * plotW,
      y: py(val),
      val
    }));

    const days = mode === "spread" ? aggregateSessionBars(validRows) : null;
    const spreadPoints = days ? days.map((day, i) => ({
      x: days.length === 1 ? L + plotW / 2 : L + (i / (days.length - 1)) * plotW,
      y: py(day.close),
      val: day.close
    })) : null;

    // 1. Horizontal Grid Lines + Price Labels
    ctx.font = "600 11px 'Inter', system-ui, -apple-system, sans-serif";
    ctx.textAlign = "right";
    ctx.lineWidth = 1;

    for (let i = 0; i <= 4; i++) {
      const gy = T + (plotH * i / 4);
      ctx.strokeStyle = colorGrid;
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(L, gy);
      ctx.lineTo(width - R, gy);
      ctx.stroke();

      const gridVal = max - ((max - min) * i / 4);
      ctx.fillStyle = colorTextTertiary;
      ctx.fillText(Math.round(gridVal).toLocaleString("en-IN"), L - 8, gy + 3.5);
    }

    // 2. Period Open Baseline (dashed reference)
    const openY = mode === "spread" ? py(days[0].open) : points[0].y;
    ctx.strokeStyle = colorReference;
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(L, openY);
    ctx.lineTo(width - R, openY);
    ctx.stroke();
    ctx.setLineDash([]);

    if (mode === "spread") {
      // 3a. Session Candlesticks (AM / PM)
      const barW = Math.max(6, Math.min(26, (plotW / Math.max(1, days.length)) * 0.72));
      const colorUp = themeToken("--candle-up", isNight ? "#34d399" : "#047857");
      const colorDown = themeToken("--candle-down", isNight ? "#fb7185" : "#be123c");
      const fillUp = themeToken("--candle-up-fill", isNight ? "rgba(52, 211, 153, 0.34)" : "rgba(4, 120, 87, 0.26)");
      const fillDown = themeToken("--candle-down-fill", isNight ? "rgba(251, 113, 133, 0.34)" : "rgba(190, 18, 60, 0.26)");

      days.forEach((day, i) => {
        const cx = spreadPoints[i].x;
        const isUp = day.close >= day.open;
        const yHigh = py(day.high);
        const yLow = py(day.low);
        const yOpen = py(day.open);
        const yClose = py(day.close);
        const yBodyTop = Math.min(yOpen, yClose);
        const yBodyBot = Math.max(yOpen, yClose);
        const barH = Math.max(4, yBodyBot - yBodyTop);

        const strokeColor = isUp ? colorUp : colorDown;
        const fillColor = isUp ? fillUp : fillDown;

        // Wick
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(cx, yHigh);
        ctx.lineTo(cx, yLow);
        ctx.stroke();

        // Body
        ctx.fillStyle = fillColor;
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = 1.2;
        const r = Math.min(3, barW / 4, barH / 2);
        ctx.beginPath();
        ctx.moveTo(cx - barW / 2 + r, yBodyTop);
        ctx.arcTo(cx + barW / 2, yBodyTop, cx + barW / 2, yBodyTop + barH, r);
        ctx.arcTo(cx + barW / 2, yBodyTop + barH, cx - barW / 2, yBodyTop + barH, r);
        ctx.arcTo(cx - barW / 2, yBodyTop + barH, cx - barW / 2, yBodyTop, r);
        ctx.arcTo(cx - barW / 2, yBodyTop, cx + barW / 2, yBodyTop, r);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      });
    } else {
      // 3b. Monotone Cubic Spline with Ambient Glow Gradient
      drawSpline(ctx, points);
      ctx.lineTo(points[points.length - 1].x, height - B);
      ctx.lineTo(points[0].x, height - B);
      ctx.closePath();

      const fillGrad = ctx.createLinearGradient(0, T, 0, height - B);
      fillGrad.addColorStop(0, colorFillStrong);
      fillGrad.addColorStop(0.45, colorFillSoft);
      fillGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = fillGrad;
      ctx.fill();

      // Ambient glow line
      drawSpline(ctx, points);
      ctx.strokeStyle = colorLineGlow;
      ctx.lineWidth = 4.5;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.stroke();

      // Crisp line
      drawSpline(ctx, points);
      ctx.strokeStyle = colorPrimary;
      ctx.lineWidth = 2.2;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.stroke();
    }

    // 4. Interactive scrub crosshair aligned to bars (spread) or valid points (spline).
    const barCount = mode === "spread" ? days.length : validRows.length;
    const barDates = mode === "spread"
      ? days.map(d => d.date)
      : validRows.map(v => (v.row.date !== null && v.row.date !== undefined ? String(v.row.date).trim() : ""));
    const activeIdx = (scrubIndex >= 0 && scrubIndex < barCount) ? scrubIndex : barCount - 1;
    const activePt = mode === "spread" ? spreadPoints[activeIdx] : points[activeIdx];
    const activeVal = mode === "spread" ? days[activeIdx].close : values[activeIdx];
    const activeItem = mode === "spread" ? days[activeIdx].row : validRows[activeIdx].row;

    if (scrubIndex >= 0) {
      // Vertical crosshair
      ctx.strokeStyle = colorPrimary;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(activePt.x, T);
      ctx.lineTo(activePt.x, height - B);
      ctx.stroke();

      // Horizontal crosshair to Y-axis
      ctx.beginPath();
      ctx.moveTo(L, activePt.y);
      ctx.lineTo(activePt.x, activePt.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Active point circle
    ctx.fillStyle = colorPrimary;
    ctx.beginPath();
    ctx.arc(activePt.x, activePt.y, scrubIndex >= 0 ? 5.5 : 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = themeToken("--chart-dot-border", isNight ? "#090b10" : "#ffffff");
    ctx.lineWidth = 2.5;
    ctx.stroke();

    const baseStart = mode === "spread" ? days[0].open : values[0];
    const baseEnd = mode === "spread" ? days[days.length - 1].close : values[values.length - 1];
    const delta = baseEnd - baseStart;
    const pct = baseStart ? (delta / baseStart * 100) : 0;

    return {
      min: min0,
      max: max0,
      delta,
      pct,
      high: max0,
      low: min0,
      activePt,
      activeIdx,
      activeVal,
      activeItem,
      barCount,
      barDates,
      days,
      L,
      R,
      T,
      B,
      plotW,
      plotH,
      plotBounds: { L, R, T, B, plotW, plotH, width, height }
    };
  }

  // Legacy fallback
  function drawSplineChart(canvas, dataPoints, isNight) {
    return drawInteractiveChart(canvas, dataPoints, { isNight: !!isNight, mode: "spline" });
  }

  return {
    PLOT_MARGINS,
    computeEMA,
    computeSMA,
    computeRSI,
    computeMonotonePoints,
    drawMonotoneSvgPath,
    drawSpline,
    drawInteractiveChart,
    drawSplineChart
  };
});
