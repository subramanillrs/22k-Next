/**
 * ============================================================================
 * CHENNAI 22K GOLD NEXT: SCHEME YIELD OPTIMIZER & XIRR SOLVER (v51)
 * ============================================================================
 * - Safeguarded Brent-Newton XIRR solver (ACT/365F, sorted, validated,
 *   scale-invariant relative tolerance, log-sum-exp overflow protection).
 * - Fixed-day UTC billing schedule (zero Jan 29-31 setMonth drift).
 * - Exact analytical harmonic-mean breakeven price theorem.
 * - Realistic Tamil Nadu jeweller scheme profiles (GRT Golden Eleven Flexi,
 *   Lalitha 11-Month, Tanishq Golden Harvest, Kalyan Dhanvarsha) with
 *   3% GST + ₹45 HUID applied post-waiver / post-discount and apples-to-apples
 *   post-tax / post-VA comparison.
 */

(function(root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.SchemeOptimizer = factory();
  }
})(typeof self !== "undefined" ? self : this, function() {
  "use strict";

  const MS_PER_DAY = 86400000;
  const DAY_COUNT_BASIS = 365; // ACT/365F
  const MIN_RATE = -0.9999;
  const MAX_RATE = 1e6;

  const DEFAULTS = Object.freeze({
    gstPct: 3.0,
    huidFee: 45,
    vaWaiverCapPct: 18.0,
    defaultVaPct: 14.0,
    coinPremiumPct: 2.0,
    coinSellSpreadPct: 1.0,
    dayCount: DAY_COUNT_BASIS,
    minRate: MIN_RATE,
    maxRate: MAX_RATE
  });

  /**
   * Realistic Tamil Nadu jeweller scheme profiles.
   * Note: Published terms vary by showroom/year; users should confirm against
   * the active scheme booklet before enrolling.
   */
  const SCHEME_PROFILES = Object.freeze({
    grt: Object.freeze({
      id: "grt",
      name: "GRT Golden Eleven Flexi",
      type: "weight",
      installments: 11,
      maturityMonths: 11,
      vaWaiverCapPct: 18.0,
      bonusFraction: 0.0,
      notes: "11 equal monthly instalments; weight-accumulated with VA waiver capped at 18%. 3% GST + ₹45 HUID payable post-waiver at redemption."
    }),
    lalitha: Object.freeze({
      id: "lalitha",
      name: "Lalitha 11-Month",
      type: "weight",
      installments: 11,
      maturityMonths: 11,
      vaWaiverCapPct: 18.0,
      bonusFraction: 0.0,
      notes: "11 equal monthly instalments; weight-accumulated with VA waiver capped at ~18% (some showroom variants offer 1st-instalment or 50% VA offers). 3% GST + ₹45 HUID payable post-waiver."
    }),
    tanishq: Object.freeze({
      id: "tanishq",
      name: "Tanishq Golden Harvest",
      type: "cash",
      installments: 10,
      maturityMonths: 12,
      vaWaiverCapPct: 0.0,
      bonusFraction: 0.75,
      tiers: Object.freeze([
        Object.freeze({ label: "300-329 days (55%)", minDays: 300, maxDays: 329, maturityMonths: 10, bonusFraction: 0.55 }),
        Object.freeze({ label: "330-364 days (65%)", minDays: 330, maxDays: 364, maturityMonths: 11, bonusFraction: 0.65 }),
        Object.freeze({ label: "365+ days (75%)", minDays: 365, maxDays: 421, maturityMonths: 12, bonusFraction: 0.75 })
      ]),
      notes: "10 monthly instalments; cash discount of 55% (300d), 65% (330d), or up to 75% (365+d) of 1 month's instalment. 3% GST + ₹45 HUID payable post-discount."
    }),
    kalyan: Object.freeze({
      id: "kalyan",
      name: "Kalyan Dhanvarsha",
      type: "cash",
      installments: 11,
      maturityMonths: 11,
      vaWaiverCapPct: 0.0,
      bonusFraction: 1.0,
      tiers: Object.freeze([
        Object.freeze({ label: "11-month bonus (classic 11+1)", installments: 11, maturityMonths: 11, bonusFraction: 1.0 }),
        Object.freeze({ label: "6-month half-bonus (indicative)", installments: 6, maturityMonths: 6, bonusFraction: 0.5 })
      ]),
      notes: "Indicative 11-month cash bonus tier (1 month bonus; published Kalyan Dhanvarsha/Dhan Samriddhi plans vary by showroom & tenure). 3% GST + ₹45 HUID payable post-discount."
    })
  });

  const BRACKET_GRID = [
    MIN_RATE, -0.999, -0.99, -0.95, -0.9, -0.75, -0.5, -0.25, -0.1,
    0.0, 0.02, 0.05, 0.1, 0.15, 0.25, 0.4, 0.6, 1.0, 2.0, 5.0,
    10.0, 50.0, 100.0, 1e3, 1e4, 1e5, MAX_RATE
  ];

  // ==========================================================================
  // DATE & BILLING HELPERS (Timezone-safe UTC YYYY-MM-DD, no setMonth drift)
  // ==========================================================================

  function isPositiveFinite(v) {
    return typeof v === "number" && Number.isFinite(v) && v > 0;
  }

  function isNonNegativeFinite(v) {
    return typeof v === "number" && Number.isFinite(v) && v >= 0;
  }

  function getTodayISTDateStr() {
    const istMs = Date.now() + 5.5 * 3600000;
    return new Date(istMs).toISOString().slice(0, 10);
  }

  function parseDateOnlyParts(input) {
    if (typeof input === "string") {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input.trim());
      if (!m) return null;
      const year = Number(m[1]);
      const monthIndex = Number(m[2]) - 1;
      const day = Number(m[3]);
      const check = new Date(Date.UTC(year, monthIndex, day));
      if (
        check.getUTCFullYear() !== year ||
        check.getUTCMonth() !== monthIndex ||
        check.getUTCDate() !== day
      ) {
        return null;
      }
      return { year, monthIndex, day };
    }
    if (input instanceof Date && Number.isFinite(input.getTime())) {
      return {
        year: input.getUTCFullYear(),
        monthIndex: input.getUTCMonth(),
        day: input.getUTCDate()
      };
    }
    return null;
  }

  function resolveStartParts(startDate) {
    if (startDate === undefined || startDate === null) {
      return parseDateOnlyParts(getTodayISTDateStr());
    }
    if (startDate instanceof Date && Number.isFinite(startDate.getTime())) {
      const isLocalMidnight =
        startDate.getHours() === 0 &&
        startDate.getMinutes() === 0 &&
        startDate.getSeconds() === 0 &&
        startDate.getMilliseconds() === 0;
      if (isLocalMidnight) {
        return {
          year: startDate.getFullYear(),
          monthIndex: startDate.getMonth(),
          day: startDate.getDate()
        };
      }
      return {
        year: startDate.getUTCFullYear(),
        monthIndex: startDate.getUTCMonth(),
        day: startDate.getUTCDate()
      };
    }
    return parseDateOnlyParts(startDate);
  }

  function formatUtcDate(year, monthIndex, day) {
    const y = String(year).padStart(4, "0");
    const m = String(monthIndex + 1).padStart(2, "0");
    const d = String(day).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function addMonthsClamped(year, monthIndex, billingDay, monthsToAdd) {
    const totalMonths = year * 12 + monthIndex + monthsToAdd;
    const targetYear = Math.floor(totalMonths / 12);
    const targetMonth = ((totalMonths % 12) + 12) % 12;
    const daysInMonth = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
    const clampedDay = Math.min(billingDay, daysInMonth);
    return formatUtcDate(targetYear, targetMonth, clampedDay);
  }

  /**
   * Generates a fixed-day monthly billing schedule clamped to each month's last
   * valid calendar day (e.g., Jan 31 -> Feb 28 -> Mar 31 -> Apr 30).
   */
  function generateBillingDates(startDate, count) {
    if (!Number.isInteger(count) || count < 1) return null;
    const parts = resolveStartParts(startDate);
    if (!parts) return null;
    const dates = [];
    for (let m = 0; m < count; m++) {
      dates.push(addMonthsClamped(parts.year, parts.monthIndex, parts.day, m));
    }
    return dates;
  }

  function parseCashflowTimestamp(raw, useLocalMidnight) {
    if (typeof raw === "string") {
      const trimmed = raw.trim();
      const dateOnly = parseDateOnlyParts(trimmed);
      if (dateOnly) {
        return Date.UTC(dateOnly.year, dateOnly.monthIndex, dateOnly.day);
      }
      if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
        return NaN; // Invalid calendar date such as 2026-02-30
      }
      const parsed = Date.parse(trimmed);
      return Number.isFinite(parsed) ? parsed : NaN;
    }
    if (raw instanceof Date) {
      const ms = raw.getTime();
      if (!Number.isFinite(ms)) return NaN;
      if (useLocalMidnight) {
        return Date.UTC(raw.getFullYear(), raw.getMonth(), raw.getDate());
      }
      return ms;
    }
    if (typeof raw === "number") {
      return Number.isFinite(raw) ? raw : NaN;
    }
    return NaN;
  }

  // ==========================================================================
  // SAFEGUARDED BRENT-NEWTON XIRR SOLVER (ACT/365F)
  // ==========================================================================

  function normalizeCashflows(cashflows) {
    if (!Array.isArray(cashflows) || cashflows.length < 2) return null;

    // If every Date entry is local midnight, map to UTC calendar dates to avoid DST drift.
    let dateObjects = 0;
    let localMidnightObjects = 0;
    for (let i = 0; i < cashflows.length; i++) {
      const cf = cashflows[i];
      if (!cf || typeof cf !== "object") return null;
      if (typeof cf.amount !== "number" || !Number.isFinite(cf.amount)) return null;
      if (cf.date instanceof Date) {
        if (!Number.isFinite(cf.date.getTime())) return null;
        dateObjects++;
        if (
          cf.date.getHours() === 0 &&
          cf.date.getMinutes() === 0 &&
          cf.date.getSeconds() === 0 &&
          cf.date.getMilliseconds() === 0
        ) {
          localMidnightObjects++;
        }
      }
    }
    const useLocalMidnight = dateObjects > 0 && dateObjects === localMidnightObjects;

    const raw = new Array(cashflows.length);
    for (let i = 0; i < cashflows.length; i++) {
      const timeMs = parseCashflowTimestamp(cashflows[i].date, useLocalMidnight);
      if (!Number.isFinite(timeMs)) return null;
      raw[i] = { timeMs, amount: cashflows[i].amount };
    }

    raw.sort((a, b) => a.timeMs - b.timeMs);

    // Aggregate flows sharing the exact same timestamp and drop net zeros.
    const merged = [];
    for (let i = 0; i < raw.length; i++) {
      if (merged.length > 0 && merged[merged.length - 1].timeMs === raw[i].timeMs) {
        merged[merged.length - 1].amount += raw[i].amount;
      } else {
        merged.push({ timeMs: raw[i].timeMs, amount: raw[i].amount });
      }
    }
    const nonzero = merged.filter((f) => f.amount !== 0);
    if (nonzero.length < 2) return null;

    let hasPositive = false;
    let hasNegative = false;
    let scale = 0;
    for (let i = 0; i < nonzero.length; i++) {
      const amt = nonzero[i].amount;
      if (amt > 0) hasPositive = true;
      if (amt < 0) hasNegative = true;
      const absAmt = Math.abs(amt);
      if (absAmt > scale) scale = absAmt;
    }
    if (!hasPositive || !hasNegative || scale <= 0) return null;

    const t0 = nonzero[0].timeMs;
    const tMax = (nonzero[nonzero.length - 1].timeMs - t0) / (DAY_COUNT_BASIS * MS_PER_DAY);
    if (!Number.isFinite(tMax) || tMax <= 0) return null;

    const flows = nonzero.map((f) => ({
      t: (f.timeMs - t0) / (DAY_COUNT_BASIS * MS_PER_DAY),
      s: f.amount / scale
    }));
    return flows;
  }

  /**
   * Overflow-safe log-sum-exp evaluation of scaled NPV and its derivative.
   * Factoring out exp(maxExp) keeps all weights in [0, 1] and preserves exact
   * sign and exact Newton ratio f / df for any finite r > -1.
   */
  function evalNpv(flows, r) {
    if (!Number.isFinite(r) || r <= -1) return null;
    const log1p = Math.log1p(r);
    let maxExp = -Infinity;
    const exps = new Array(flows.length);
    for (let i = 0; i < flows.length; i++) {
      const e = -flows[i].t * log1p;
      exps[i] = e;
      if (e > maxExp) maxExp = e;
    }
    let f = 0;
    let absSum = 0;
    let dfSum = 0;
    for (let i = 0; i < flows.length; i++) {
      const w = Math.exp(exps[i] - maxExp);
      const term = flows[i].s * w;
      f += term;
      absSum += Math.abs(term);
      dfSum += flows[i].t * term;
    }
    const df = -dfSum / (1 + r);
    if (!Number.isFinite(f) || !Number.isFinite(absSum) || !Number.isFinite(df)) {
      return null;
    }
    return { f, absSum, df };
  }

  function isResidualSmall(ev, resTol) {
    return ev !== null && ev.absSum > 0 && Math.abs(ev.f) <= resTol * ev.absSum;
  }

  function findClosestBracket(flows, guess, resTol) {
    const uniquePoints = BRACKET_GRID.slice();
    if (guess > MIN_RATE && guess < MAX_RATE) {
      uniquePoints.push(guess);
    }
    uniquePoints.sort((a, b) => a - b);

    const pts = [];
    const vals = [];
    for (let i = 0; i < uniquePoints.length; i++) {
      const x = uniquePoints[i];
      if (pts.length > 0 && x === pts[pts.length - 1]) continue;
      const ev = evalNpv(flows, x);
      if (!ev) continue;
      if (isResidualSmall(ev, Math.min(resTol, 1e-12))) {
        return { exactRoot: x };
      }
      pts.push(x);
      vals.push(ev);
    }

    let bestBracket = null;
    let bestDist = Infinity;
    for (let i = 0; i < pts.length - 1; i++) {
      const f1 = vals[i].f;
      const f2 = vals[i + 1].f;
      if ((f1 < 0 && f2 > 0) || (f1 > 0 && f2 < 0)) {
        const dist = (guess >= pts[i] && guess <= pts[i + 1])
          ? 0
          : Math.min(Math.abs(guess - pts[i]), Math.abs(guess - pts[i + 1]));
        if (dist < bestDist) {
          bestDist = dist;
          bestBracket = { a: pts[i], fa: vals[i], b: pts[i + 1], fb: vals[i + 1] };
        }
      }
    }
    return bestBracket;
  }

  function tryTangentNewton(flows, guess, maxIter, resTol, stepTol) {
    let r = guess;
    for (let i = 0; i < Math.min(maxIter, 40); i++) {
      const ev = evalNpv(flows, r);
      if (!ev) return null;
      if (isResidualSmall(ev, resTol)) return r;
      if (Math.abs(ev.df) < 1e-18) return null;
      let next = r - ev.f / ev.df;
      if (!Number.isFinite(next)) return null;
      if (next <= MIN_RATE) next = 0.5 * (r + MIN_RATE);
      if (next >= MAX_RATE) next = 0.5 * (r + MAX_RATE);
      if (Math.abs(next - r) <= stepTol * Math.max(1, Math.abs(r))) {
        const check = evalNpv(flows, next);
        return isResidualSmall(check, resTol) ? next : null;
      }
      r = next;
    }
    return null;
  }

  /**
   * Safeguarded Brent-Newton XIRR solver using ACT/365F day count.
   * Returns annual effective rate as a decimal (e.g., 0.12 for 12%), or null
   * if cashflows are invalid, same-signed, or fail to converge.
   */
  function solveXIRR(cashflows, guess = 0.15, maxIter = 100, tol = 1e-6) {
    const flows = normalizeCashflows(cashflows);
    if (!flows) return null;

    const safeGuess = (typeof guess === "number" && Number.isFinite(guess) && guess > MIN_RATE && guess < MAX_RATE)
      ? guess
      : 0.15;
    const safeMaxIter = (typeof maxIter === "number" && Number.isFinite(maxIter) && maxIter >= 1)
      ? Math.min(Math.floor(maxIter), 1000)
      : 100;
    const stepTol = (typeof tol === "number" && Number.isFinite(tol) && tol > 0)
      ? Math.min(tol, 1e-3)
      : 1e-6;
    const resTol = Math.min(stepTol, 1e-9);

    const guessEval = evalNpv(flows, safeGuess);
    if (isResidualSmall(guessEval, resTol)) return safeGuess;

    const bracket = findClosestBracket(flows, safeGuess, resTol);
    if (!bracket) {
      // Handle rare even-multiplicity tangent roots (e.g., [-100, +200, -100]).
      return tryTangentNewton(flows, safeGuess, safeMaxIter, resTol, stepTol);
    }
    if (Object.prototype.hasOwnProperty.call(bracket, "exactRoot")) {
      return bracket.exactRoot;
    }

    let a = bracket.a;
    let b = bracket.b;
    let fa = bracket.fa;
    let fb = bracket.fb;

    if (Math.abs(fa.f) < Math.abs(fb.f)) {
      const tx = a; a = b; b = tx;
      const tf = fa; fa = fb; fb = tf;
    }

    let c = a;
    let fc = fa;
    let d = b - a;
    let e = d;

    for (let iter = 0; iter < safeMaxIter; iter++) {
      if ((fb.f > 0 && fc.f > 0) || (fb.f < 0 && fc.f < 0)) {
        c = a;
        fc = fa;
        d = b - a;
        e = d;
      }
      if (Math.abs(fc.f) < Math.abs(fb.f)) {
        a = b; b = c; c = a;
        fa = fb; fb = fc; fc = fa;
      }

      const relTol = 2 * Number.EPSILON * Math.abs(b) + 0.5 * stepTol * Math.max(1, Math.abs(b));
      const m = 0.5 * (c - b);

      if (isResidualSmall(fb, resTol) || (Math.abs(m) <= relTol && isResidualSmall(fb, Math.max(resTol, 1e-3)))) {
        return (Number.isFinite(b) && b >= MIN_RATE && b <= MAX_RATE) ? b : null;
      }

      // Prefer a safeguarded Newton step when it stays strictly inside the bracket
      // and converges faster than halving.
      let usedNewton = false;
      const lo = Math.min(b, c);
      const hi = Math.max(b, c);
      const width = hi - lo;
      if (Math.abs(fb.df) > 1e-18) {
        const newtonCand = b - fb.f / fb.df;
        if (
          Number.isFinite(newtonCand) &&
          newtonCand > lo + 1e-12 * width &&
          newtonCand < hi - 1e-12 * width &&
          Math.abs(newtonCand - b) < 0.5 * Math.abs(e)
        ) {
          e = d;
          d = newtonCand - b;
          usedNewton = true;
        }
      }

      if (!usedNewton) {
        if (Math.abs(e) >= relTol && Math.abs(fa.f) > Math.abs(fb.f)) {
          const s = fb.f / fa.f;
          let p;
          let q;
          if (a === c) {
            // Secant step
            p = 2 * m * s;
            q = 1 - s;
          } else {
            // Inverse quadratic interpolation
            q = fa.f / fc.f;
            const rRatio = fb.f / fc.f;
            p = s * (2 * m * q * (q - rRatio) - (b - a) * (rRatio - 1));
            q = (q - 1) * (rRatio - 1) * (s - 1);
          }
          if (p > 0) q = -q;
          p = Math.abs(p);
          const minBound = Math.min(3 * m * q - Math.abs(relTol * q), Math.abs(e * q));
          if (q !== 0 && 2 * p < minBound) {
            e = d;
            d = p / q;
          } else {
            d = m;
            e = m;
          }
        } else {
          d = m;
          e = m;
        }
      }

      a = b;
      fa = fb;
      if (Math.abs(d) > relTol) {
        b += d;
      } else {
        b += m > 0 ? relTol : -relTol;
      }
      if (b < MIN_RATE) b = MIN_RATE;
      if (b > MAX_RATE) b = MAX_RATE;

      const nextEv = evalNpv(flows, b);
      if (!nextEv) return null;
      fb = nextEv;
    }

    return null;
  }

  // ==========================================================================
  // ANALYTICAL HARMONIC MEAN & BREAKEVEN PRICE THEOREM
  // ==========================================================================

  /**
   * Exact harmonic mean H = n / sum(1 / P_i) of monthly purchase prices.
   */
  function computeHarmonicMean(prices) {
    if (!Array.isArray(prices) || prices.length === 0) return null;
    let invSum = 0;
    for (let i = 0; i < prices.length; i++) {
      const p = prices[i];
      if (!isPositiveFinite(p)) return null;
      invSum += 1 / p;
    }
    if (!isPositiveFinite(invSum)) return null;
    const h = prices.length / invSum;
    return Number.isFinite(h) ? h : null;
  }

  /**
   * Exact Harmonic Mean Breakeven Gold Price Theorem.
   * Maturity price P* at which a cash scheme (months instalments, bonusFraction
   * bonus) matches a weight scheme that locked grams at harmonic mean H and
   * waives effective VA%:
   *   P* = H * (months + bonusFraction) / (months * (1 + effectiveVaPct / 100))
   * Note: Pass waiverCapPct (e.g., 18) if comparing jewellery VA above the cap.
   * harmonicRate is required (no hardcoded fallback); returns null if invalid.
   */
  function computeBreakevenPrice(harmonicRate, vaPct = DEFAULTS.defaultVaPct, bonusFraction = 1.0, months = 11, waiverCapPct = null) {
    if (!isPositiveFinite(harmonicRate)) return null;
    if (!isNonNegativeFinite(vaPct)) return null;
    if (!isNonNegativeFinite(bonusFraction)) return null;
    if (!isPositiveFinite(months)) return null;
    if (waiverCapPct !== null && waiverCapPct !== undefined && !isNonNegativeFinite(waiverCapPct)) {
      return null;
    }

    const effectiveWaivedVaPct = (waiverCapPct !== null && waiverCapPct !== undefined)
      ? Math.min(vaPct, waiverCapPct)
      : vaPct;
    const breakeven = harmonicRate * (months + bonusFraction) / (months * (1 + effectiveWaivedVaPct / 100));
    return Number.isFinite(breakeven) ? Math.round(breakeven) : null;
  }

  // ==========================================================================
  // SCHEME SIMULATORS (Post-waiver / Post-discount GST + HUID, Fixed-day)
  // ==========================================================================

  function roundTo(value, decimals) {
    if (!Number.isFinite(value)) return null;
    const factor = Math.pow(10, decimals);
    return Math.round(value * factor) / factor;
  }

  function validateCommonOptions(options, defaultMaturityMonths) {
    const opts = (options && typeof options === "object") ? options : {};
    const growthPct = opts.growthPct !== undefined ? opts.growthPct : 0.0;
    const gstPct = opts.gstPct !== undefined ? opts.gstPct : DEFAULTS.gstPct;
    const huidFee = opts.huidFee !== undefined ? opts.huidFee : DEFAULTS.huidFee;
    const maturityMonths = opts.maturityMonths !== undefined ? opts.maturityMonths : defaultMaturityMonths;

    if (typeof growthPct !== "number" || !Number.isFinite(growthPct) || growthPct <= -100) return null;
    if (!isNonNegativeFinite(gstPct)) return null;
    if (!isNonNegativeFinite(huidFee)) return null;
    if (!Number.isInteger(maturityMonths) || maturityMonths < 1) return null;

    const startParts = resolveStartParts(opts.startDate);
    if (!startParts) return null;

    return {
      growthPct,
      gstPct,
      huidFee,
      maturityMonths,
      startParts,
      profile: typeof opts.profile === "string" ? opts.profile : null,
      jewelleryVaPct: opts.jewelleryVaPct,
      vaWaiverCapPct: opts.vaWaiverCapPct
    };
  }

  /**
   * Weight-based Scheme (e.g. GRT Golden Eleven Flexi, Lalitha 11-Month).
   * Converts each fixed-day monthly instalment into gold grams at the compounded
   * rate. At maturity, waives jewellery VA up to min(vaWaivedPct, vaWaiverCapPct).
   * 3% GST + ₹45 HUID are applied post-waiver (on baseGold + residualVA + HUID),
   * matching the app's Purchase Calculator convention.
   */
  function simulateWeightScheme(monthlyAmount = 10000, months = 11, currentRate, vaWaivedPct = 18.0, options = {}) {
    if (!isPositiveFinite(monthlyAmount)) return null;
    if (!Number.isInteger(months) || months < 1) return null;
    if (!isPositiveFinite(currentRate)) return null;
    if (!isNonNegativeFinite(vaWaivedPct)) return null;

    const common = validateCommonOptions(options, months);
    if (!common || common.maturityMonths < months - 1) return null;

    const vaWaiverCapPct = common.vaWaiverCapPct !== undefined ? common.vaWaiverCapPct : DEFAULTS.vaWaiverCapPct;
    const jewelleryVaPct = common.jewelleryVaPct !== undefined ? common.jewelleryVaPct : vaWaivedPct;
    if (!isNonNegativeFinite(vaWaiverCapPct) || !isNonNegativeFinite(jewelleryVaPct)) return null;

    const cappedWaiverPct = Math.min(vaWaivedPct, vaWaiverCapPct);
    const effectiveVaWaivedPct = Math.min(jewelleryVaPct, cappedWaiverPct);
    const residualVaPct = Math.max(0, jewelleryVaPct - effectiveVaWaivedPct);

    const monthlyFactor = Math.pow(1 + common.growthPct / 100, 1 / 12);
    const monthlyPrices = [];
    const baseFlows = [];
    let accumulatedGrams = 0;

    for (let m = 0; m < months; m++) {
      const rateM = currentRate * Math.pow(monthlyFactor, m);
      monthlyPrices.push(rateM);
      accumulatedGrams += monthlyAmount / rateM;
      baseFlows.push({
        date: addMonthsClamped(common.startParts.year, common.startParts.monthIndex, common.startParts.day, m),
        amount: -monthlyAmount
      });
    }

    const startDate = baseFlows[0].date;
    const maturityDate = addMonthsClamped(
      common.startParts.year,
      common.startParts.monthIndex,
      common.startParts.day,
      common.maturityMonths
    );
    const maturityRate = currentRate * Math.pow(monthlyFactor, common.maturityMonths);
    const harmonicMeanRate = computeHarmonicMean(monthlyPrices);

    const totalDeposited = monthlyAmount * months;
    const baseGoldValue = accumulatedGrams * maturityRate;
    const grossVaAmount = baseGoldValue * (jewelleryVaPct / 100);
    const vaWaivedAmount = baseGoldValue * (effectiveVaWaivedPct / 100);
    const residualVaAmount = baseGoldValue * (residualVaPct / 100);
    const totalRedeemableValue = baseGoldValue + vaWaivedAmount;

    // Post-waiver invoice billing: 3% GST + ₹45 HUID on gold + residual VA + HUID.
    const taxableValue = baseGoldValue + residualVaAmount + common.huidFee;
    const gstAmount = taxableValue * (common.gstPct / 100);
    const extraPayableAtMaturity = residualVaAmount + common.huidFee + gstAmount;
    const totalOutOfPocket = totalDeposited + extraPayableAtMaturity;

    // Walk-in retail cost for the exact same ornament on maturity day.
    const walkInRetailBill = (baseGoldValue + grossVaAmount + common.huidFee) * (1 + common.gstPct / 100);
    const netSavingsVsWalkIn = walkInRetailBill - totalOutOfPocket;
    const netMaturityInflow = walkInRetailBill - extraPayableAtMaturity;
    const netPostTaxValue = totalRedeemableValue - gstAmount - common.huidFee;

    const cashflows = baseFlows.concat([{ date: maturityDate, amount: netMaturityInflow }]);
    const postTaxNetFlows = baseFlows.concat([{ date: maturityDate, amount: netPostTaxValue }]);
    const preTaxFlows = baseFlows.concat([{ date: maturityDate, amount: totalRedeemableValue }]);

    const xirr = solveXIRR(cashflows);
    const postTaxNetXirr = solveXIRR(postTaxNetFlows);
    const preTaxXirr = solveXIRR(preTaxFlows);

    return {
      profile: common.profile,
      months,
      maturityMonths: common.maturityMonths,
      startDate,
      maturityDate,
      growthPct: common.growthPct,
      harmonicMeanRate: roundTo(harmonicMeanRate, 2),
      maturityRate: roundTo(maturityRate, 2),
      accumulatedGrams: roundTo(accumulatedGrams, 4),
      gramsObtained: roundTo(accumulatedGrams, 4),
      totalDeposited: Math.round(totalDeposited),
      baseGoldValue: Math.round(baseGoldValue),
      jewelleryVaPct,
      vaWaiverCapPct,
      effectiveVaWaivedPct,
      residualVaPct,
      grossVaAmount: Math.round(grossVaAmount),
      vaWaivedAmount: Math.round(vaWaivedAmount),
      residualVaAmount: Math.round(residualVaAmount),
      totalRedeemableValue: Math.round(totalRedeemableValue),
      gstPct: common.gstPct,
      huidFee: Math.round(common.huidFee),
      taxableValue: Math.round(taxableValue),
      gstAmount: Math.round(gstAmount),
      extraPayableAtMaturity: Math.round(extraPayableAtMaturity),
      totalOutOfPocket: Math.round(totalOutOfPocket),
      walkInRetailBill: Math.round(walkInRetailBill),
      netSavingsVsWalkIn: Math.round(netSavingsVsWalkIn),
      netPostTaxValue: Math.round(netPostTaxValue),
      effectiveCostPerGram: roundTo(totalOutOfPocket / accumulatedGrams, 2),
      effectiveXIRRPct: xirr !== null ? roundTo(xirr * 100, 2) : null,
      postTaxNetXIRRPct: postTaxNetXirr !== null ? roundTo(postTaxNetXirr * 100, 2) : null,
      preTaxXIRRPct: preTaxXirr !== null ? roundTo(preTaxXirr * 100, 2) : null,
      cashflows
    };
  }

  /**
   * Cash-based Scheme (e.g. Tanishq Golden Harvest 10m / up to 75% discount,
   * Kalyan Dhanvarsha 11m / 1-month bonus tier).
   * Gold price is fixed only at maturity, where the voucher buys jewellery
   * inclusive of jewelleryVaPct. 3% GST + ₹45 HUID are applied post-discount
   * (on voucherValue - bonusAmount + HUID = totalDeposited + HUID).
   */
  function simulateCashScheme(monthlyAmount = 10000, months = 11, bonusFraction = 1.0, currentRate, options = {}) {
    if (!isPositiveFinite(monthlyAmount)) return null;
    if (!Number.isInteger(months) || months < 1) return null;
    if (!isNonNegativeFinite(bonusFraction)) return null;
    if (!isPositiveFinite(currentRate)) return null;

    const common = validateCommonOptions(options, months);
    if (!common || common.maturityMonths < months - 1) return null;

    const jewelleryVaPct = common.jewelleryVaPct !== undefined ? common.jewelleryVaPct : DEFAULTS.defaultVaPct;
    if (!isNonNegativeFinite(jewelleryVaPct)) return null;

    const monthlyFactor = Math.pow(1 + common.growthPct / 100, 1 / 12);
    const baseFlows = [];
    for (let m = 0; m < months; m++) {
      baseFlows.push({
        date: addMonthsClamped(common.startParts.year, common.startParts.monthIndex, common.startParts.day, m),
        amount: -monthlyAmount
      });
    }

    const startDate = baseFlows[0].date;
    const maturityDate = addMonthsClamped(
      common.startParts.year,
      common.startParts.monthIndex,
      common.startParts.day,
      common.maturityMonths
    );
    const maturityRate = currentRate * Math.pow(monthlyFactor, common.maturityMonths);

    const totalDeposited = monthlyAmount * months;
    const bonusAmount = monthlyAmount * bonusFraction;
    const voucherValue = totalDeposited + bonusAmount;

    // Apples-to-apples jewellery weight purchased at maturity including VA%.
    const vaMultiplier = 1 + jewelleryVaPct / 100;
    const gramsObtained = voucherValue / (maturityRate * vaMultiplier);
    const baseGoldValue = gramsObtained * maturityRate;
    const grossVaAmount = baseGoldValue * (jewelleryVaPct / 100);

    // Post-discount invoice billing: 3% GST + ₹45 HUID on (voucher - bonus + HUID).
    const taxableValue = Math.max(0, voucherValue - bonusAmount) + common.huidFee;
    const gstAmount = taxableValue * (common.gstPct / 100);
    const extraPayableAtMaturity = common.huidFee + gstAmount;
    const totalOutOfPocket = totalDeposited + extraPayableAtMaturity;

    // Walk-in retail cost for the exact same ornament on maturity day.
    const walkInRetailBill = (voucherValue + common.huidFee) * (1 + common.gstPct / 100);
    const netSavingsVsWalkIn = walkInRetailBill - totalOutOfPocket;
    const netMaturityInflow = walkInRetailBill - extraPayableAtMaturity;
    const netPostTaxValue = voucherValue - gstAmount - common.huidFee;

    const cashflows = baseFlows.concat([{ date: maturityDate, amount: netMaturityInflow }]);
    const postTaxNetFlows = baseFlows.concat([{ date: maturityDate, amount: netPostTaxValue }]);
    const preTaxFlows = baseFlows.concat([{ date: maturityDate, amount: voucherValue }]);

    const xirr = solveXIRR(cashflows);
    const postTaxNetXirr = solveXIRR(postTaxNetFlows);
    const preTaxXirr = solveXIRR(preTaxFlows);

    return {
      profile: common.profile,
      months,
      maturityMonths: common.maturityMonths,
      bonusFraction,
      startDate,
      maturityDate,
      growthPct: common.growthPct,
      maturityRate: roundTo(maturityRate, 2),
      totalDeposited: Math.round(totalDeposited),
      bonusAmount: Math.round(bonusAmount),
      voucherValue: Math.round(voucherValue),
      totalRedeemableValue: Math.round(voucherValue),
      jewelleryVaPct,
      baseGoldValue: Math.round(baseGoldValue),
      grossVaAmount: Math.round(grossVaAmount),
      gramsObtained: roundTo(gramsObtained, 4),
      accumulatedGrams: roundTo(gramsObtained, 4),
      gstPct: common.gstPct,
      huidFee: Math.round(common.huidFee),
      taxableValue: Math.round(taxableValue),
      gstAmount: Math.round(gstAmount),
      extraPayableAtMaturity: Math.round(extraPayableAtMaturity),
      totalOutOfPocket: Math.round(totalOutOfPocket),
      walkInRetailBill: Math.round(walkInRetailBill),
      netSavingsVsWalkIn: Math.round(netSavingsVsWalkIn),
      netPostTaxValue: Math.round(netPostTaxValue),
      effectiveCostPerGram: roundTo(totalOutOfPocket / gramsObtained, 2),
      effectiveXIRRPct: xirr !== null ? roundTo(xirr * 100, 2) : null,
      postTaxNetXIRRPct: postTaxNetXirr !== null ? roundTo(postTaxNetXirr * 100, 2) : null,
      preTaxXIRRPct: preTaxXirr !== null ? roundTo(preTaxXirr * 100, 2) : null,
      cashflows
    };
  }

  /**
   * Direct physical 22K bullion coin SIP baseline (apples-to-apples benchmark).
   */
  function simulateCoinSIP(monthlyAmount = 10000, months = 11, currentRate, options = {}) {
    if (!isPositiveFinite(monthlyAmount)) return null;
    if (!Number.isInteger(months) || months < 1) return null;
    if (!isPositiveFinite(currentRate)) return null;

    const opts = (options && typeof options === "object") ? options : {};
    const common = validateCommonOptions(opts, months);
    if (!common || common.maturityMonths < months - 1) return null;

    const coinPremiumPct = opts.coinPremiumPct !== undefined ? opts.coinPremiumPct : DEFAULTS.coinPremiumPct;
    const sellSpreadPct = opts.sellSpreadPct !== undefined ? opts.sellSpreadPct : DEFAULTS.coinSellSpreadPct;
    if (!isNonNegativeFinite(coinPremiumPct) || !isNonNegativeFinite(sellSpreadPct) || sellSpreadPct >= 100) {
      return null;
    }

    const monthlyFactor = Math.pow(1 + common.growthPct / 100, 1 / 12);
    const grossCostFactor = (1 + coinPremiumPct / 100) * (1 + common.gstPct / 100);
    const baseFlows = [];
    let coinGrams = 0;

    for (let m = 0; m < months; m++) {
      const rateM = currentRate * Math.pow(monthlyFactor, m);
      coinGrams += monthlyAmount / (rateM * grossCostFactor);
      baseFlows.push({
        date: addMonthsClamped(common.startParts.year, common.startParts.monthIndex, common.startParts.day, m),
        amount: -monthlyAmount
      });
    }

    const startDate = baseFlows[0].date;
    const maturityDate = addMonthsClamped(
      common.startParts.year,
      common.startParts.monthIndex,
      common.startParts.day,
      common.maturityMonths
    );
    const maturityRate = currentRate * Math.pow(monthlyFactor, common.maturityMonths);
    const totalDeposited = monthlyAmount * months;
    const liquidValue = coinGrams * maturityRate * (1 - sellSpreadPct / 100);

    const cashflows = baseFlows.concat([{ date: maturityDate, amount: liquidValue }]);
    const xirr = solveXIRR(cashflows);

    return {
      profile: "coin_sip",
      months,
      maturityMonths: common.maturityMonths,
      startDate,
      maturityDate,
      growthPct: common.growthPct,
      maturityRate: roundTo(maturityRate, 2),
      coinPremiumPct,
      gstPct: common.gstPct,
      sellSpreadPct,
      totalDeposited: Math.round(totalDeposited),
      totalOutOfPocket: Math.round(totalDeposited),
      accumulatedGrams: roundTo(coinGrams, 4),
      gramsObtained: roundTo(coinGrams, 4),
      liquidValue: Math.round(liquidValue),
      effectiveCostPerGram: roundTo(totalDeposited / coinGrams, 2),
      effectiveXIRRPct: xirr !== null ? roundTo(xirr * 100, 2) : null,
      cashflows
    };
  }

  /**
   * Simulates a named Tamil Nadu jeweller scheme profile from SCHEME_PROFILES.
   */
  function simulateSchemeByProfile(profileId, monthlyAmount = 10000, currentRate, options = {}) {
    if (typeof profileId !== "string" || !Object.prototype.hasOwnProperty.call(SCHEME_PROFILES, profileId)) {
      return null;
    }
    const profile = SCHEME_PROFILES[profileId];
    if (!profile || !isPositiveFinite(monthlyAmount) || !isPositiveFinite(currentRate)) return null;

    const opts = (options && typeof options === "object") ? options : {};
    const vaPct = opts.vaPct !== undefined
      ? opts.vaPct
      : (opts.jewelleryVaPct !== undefined ? opts.jewelleryVaPct : DEFAULTS.defaultVaPct);

    let installments = profile.installments;
    let maturityMonths = opts.maturityMonths !== undefined ? opts.maturityMonths : profile.maturityMonths;
    let bonusFraction = opts.bonusFraction !== undefined ? opts.bonusFraction : profile.bonusFraction;

    if (profile.tiers && opts.tierIndex !== undefined && Number.isInteger(opts.tierIndex)) {
      const tier = profile.tiers[opts.tierIndex];
      if (!tier) return null;
      if (tier.installments !== undefined) installments = tier.installments;
      if (tier.maturityMonths !== undefined && opts.maturityMonths === undefined) {
        maturityMonths = tier.maturityMonths;
      }
      if (tier.bonusFraction !== undefined && opts.bonusFraction === undefined) {
        bonusFraction = tier.bonusFraction;
      }
    }

    const mergedOpts = {
      startDate: opts.startDate,
      growthPct: opts.growthPct,
      gstPct: opts.gstPct,
      huidFee: opts.huidFee,
      maturityMonths,
      jewelleryVaPct: vaPct,
      vaWaiverCapPct: opts.vaWaiverCapPct !== undefined ? opts.vaWaiverCapPct : profile.vaWaiverCapPct,
      profile: profile.id
    };

    if (profile.type === "weight") {
      const vaWaivedPct = opts.vaWaivedPct !== undefined ? opts.vaWaivedPct : profile.vaWaiverCapPct;
      return simulateWeightScheme(monthlyAmount, installments, currentRate, vaWaivedPct, mergedOpts);
    }
    return simulateCashScheme(monthlyAmount, installments, bonusFraction, currentRate, mergedOpts);
  }

  /**
   * Apples-to-apples comparison across all TN jeweller profiles + direct coin SIP.
   */
  function compareSchemes(monthlyAmount = 10000, currentRate, options = {}) {
    if (!isPositiveFinite(monthlyAmount) || !isPositiveFinite(currentRate)) return null;
    const opts = (options && typeof options === "object") ? options : {};
    const vaPct = opts.vaPct !== undefined ? opts.vaPct : DEFAULTS.defaultVaPct;
    const growthPct = opts.growthPct !== undefined ? opts.growthPct : 0.0;
    const gstPct = opts.gstPct !== undefined ? opts.gstPct : DEFAULTS.gstPct;
    const huidFee = opts.huidFee !== undefined ? opts.huidFee : DEFAULTS.huidFee;
    const startDate = opts.startDate !== undefined ? opts.startDate : getTodayISTDateStr();

    const sharedOpts = {
      startDate,
      growthPct,
      gstPct,
      huidFee,
      vaPct,
      jewelleryVaPct: vaPct
    };
    if (opts.maturityMonths !== undefined) sharedOpts.maturityMonths = opts.maturityMonths;

    const grt = simulateSchemeByProfile("grt", monthlyAmount, currentRate, sharedOpts);
    const lalitha = simulateSchemeByProfile("lalitha", monthlyAmount, currentRate, sharedOpts);
    const tanishq = simulateSchemeByProfile("tanishq", monthlyAmount, currentRate, sharedOpts);
    const kalyan = simulateSchemeByProfile("kalyan", monthlyAmount, currentRate, sharedOpts);
    const coinSip = simulateCoinSIP(monthlyAmount, 11, currentRate, {
      startDate,
      growthPct,
      gstPct,
      maturityMonths: opts.maturityMonths !== undefined ? opts.maturityMonths : 11
    });
    const coinSipTanishq = simulateCoinSIP(monthlyAmount, SCHEME_PROFILES.tanishq.installments, currentRate, {
      startDate,
      growthPct,
      gstPct,
      maturityMonths: opts.maturityMonths !== undefined ? opts.maturityMonths : SCHEME_PROFILES.tanishq.maturityMonths
    });

    if (!grt || !lalitha || !tanishq || !kalyan || !coinSip || !coinSipTanishq) return null;

    const breakevenVsKalyan = computeBreakevenPrice(
      grt.harmonicMeanRate,
      vaPct,
      SCHEME_PROFILES.kalyan.bonusFraction,
      SCHEME_PROFILES.kalyan.installments,
      SCHEME_PROFILES.grt.vaWaiverCapPct
    );
    const breakevenVsTanishq = computeBreakevenPrice(
      grt.harmonicMeanRate,
      vaPct,
      SCHEME_PROFILES.tanishq.bonusFraction,
      SCHEME_PROFILES.tanishq.installments,
      SCHEME_PROFILES.grt.vaWaiverCapPct
    );

    return {
      inputs: { monthlyAmount, currentRate, vaPct, growthPct, gstPct, huidFee, startDate },
      profiles: { grt, lalitha, tanishq, kalyan },
      coinSip,
      coinSipTanishq,
      breakevenVsKalyan,
      breakevenVsTanishq
    };
  }

  return {
    DEFAULTS,
    SCHEME_PROFILES,
    solveXIRR,
    computeHarmonicMean,
    computeBreakevenPrice,
    generateBillingDates,
    simulateWeightScheme,
    simulateCashScheme,
    simulateCoinSIP,
    simulateSchemeByProfile,
    compareSchemes
  };
});
