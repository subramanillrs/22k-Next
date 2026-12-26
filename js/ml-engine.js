/**
 * ============================================================================
 * CHENNAI 22K GOLD NEXT: MACHINE LEARNING & QUANTITATIVE RISK ENGINE
 * Vectorized clientside algorithms: Kalman Filter, ARIMA-GARCH, Monte Carlo
 * ============================================================================
 */

(function(root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.GoldMLEngine = factory();
  }
})(typeof self !== "undefined" ? self : this, function() {
  "use strict";

  const DAYS_PER_YEAR = 365;
  const SQRT_DAYS_PER_YEAR = Math.sqrt(DAYS_PER_YEAR);
  const DEFAULT_ANNUAL_VOL = 0.16;
  const PAIRWISE_GLITCH_SPREAD_THRESHOLD = 0.025; // 2.5%

  /**
   * Deterministic Mulberry32 PRNG for reproducible Monte Carlo simulations.
   */
  function createSeededPRNG(seed) {
    let s = seed >>> 0;
    return function() {
      s = (s + 0x6D2B79F5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /**
   * 1. 1-Dimensional Kalman Filter for Real-Time Price Smoothing
   * Filters momentary reporting delays and feed jitter to find true latent drift.
   *
   * Default variances are tuned for log-price series (daily return var ~1e-4).
   * When estimatedError is omitted (null/undefined), it defaults to (q + r) so
   * the filter stays well-conditioned and scale-invariant across both log-space
   * and raw INR-space series.
   */
  class KalmanFilter1D {
    constructor(processNoise = 1e-4, measurementNoise = 5e-5, estimatedError = null) {
      this.q = (Number.isFinite(processNoise) && processNoise >= 0) ? processNoise : 1e-4;
      this.r = (Number.isFinite(measurementNoise) && measurementNoise >= 0) ? measurementNoise : 5e-5;
      const defaultError = Math.max(this.q + this.r, 1e-12);
      this.initialError = (estimatedError !== null && estimatedError !== undefined && Number.isFinite(Number(estimatedError)) && Number(estimatedError) >= 0)
        ? Number(estimatedError)
        : defaultError;
      this.p = this.initialError;  // Estimation error variance
      this.x = 0;                  // Latent state estimate
      this.k = 0;                  // Kalman gain
      this.initialized = false;
    }

    init(initialValue) {
      const val = Number(initialValue);
      if (!Number.isFinite(val)) return this.x;
      this.x = val;
      this.p = this.initialError;
      this.k = 0;
      this.initialized = true;
      return this.x;
    }

    update(measurement) {
      const z = Number(measurement);
      if (!Number.isFinite(z)) return this.initialized ? this.x : NaN;
      if (!this.initialized) return this.init(z);

      // Prediction step
      this.p = this.p + this.q;

      // Update step (guard zero-variance denominator)
      const denom = this.p + this.r;
      this.k = denom > 0 ? this.p / denom : 1;
      this.x = this.x + this.k * (z - this.x);
      this.p = (1 - this.k) * this.p;

      return this.x;
    }

    filterSeries(series) {
      if (!Array.isArray(series) || !series.length) return [];
      this.initialized = false;
      this.k = 0;
      this.p = this.initialError;

      const out = new Array(series.length);
      for (let i = 0; i < series.length; i++) {
        const val = Number(series[i]);
        if (!this.initialized) {
          out[i] = Number.isFinite(val) ? this.init(val) : NaN;
        } else {
          out[i] = Number.isFinite(val) ? this.update(val) : this.x;
        }
      }
      return out;
    }
  }

  /**
   * 2. GARCH(1,1) Volatility Model (7-day/week gold series, sqrt(365))
   * sigma_t^2 = omega + alpha * epsilon_{t-1}^2 + beta * sigma_{t-1}^2
   * with stationarity constraint alpha + beta < 0.999 and demeaned shocks.
   */
  class GARCHModel {
    constructor(omega = 0.000005, alpha = 0.15, beta = 0.80) {
      this.omega = (Number.isFinite(omega) && omega > 0) ? omega : 0.000005;
      let a = (Number.isFinite(alpha) && alpha >= 0) ? alpha : 0.15;
      let b = (Number.isFinite(beta) && beta >= 0) ? beta : 0.80;
      const persistence = a + b;
      if (persistence >= 0.999) {
        const scale = 0.998 / persistence;
        a *= scale;
        b *= scale;
      }
      this.alpha = a;
      this.beta = b;
    }

    fitAndForecast(returns, horizonDays = 30) {
      const omega = (Number.isFinite(this.omega) && this.omega > 0) ? this.omega : 0.000005;
      let alpha = (Number.isFinite(this.alpha) && this.alpha >= 0) ? this.alpha : 0.15;
      let beta = (Number.isFinite(this.beta) && this.beta >= 0) ? this.beta : 0.80;
      let persistence = alpha + beta;
      if (persistence >= 0.999) {
        const scale = 0.998 / persistence;
        alpha *= scale;
        beta *= scale;
        persistence = alpha + beta;
      }

      const clean = Array.isArray(returns)
        ? returns.map(Number).filter(Number.isFinite)
        : [];

      if (clean.length < 5) {
        const fallbackDailyVol = DEFAULT_ANNUAL_VOL / SQRT_DAYS_PER_YEAR;
        const fallbackAnnualPct = Number((DEFAULT_ANNUAL_VOL * 100).toFixed(2));
        return {
          dailyVolPct: Number((fallbackDailyVol * 100).toFixed(3)),
          annualizedVolPct: fallbackAnnualPct,
          annualVolPct: fallbackAnnualPct,
          forecastAnnualizedVolPct: fallbackAnnualPct,
          currentVol: DEFAULT_ANNUAL_VOL,
          forecastVol: DEFAULT_ANNUAL_VOL,
          persistence: Number(persistence.toFixed(4))
        };
      }

      // Demean returns before computing squared innovation shocks
      let sum = 0;
      for (let i = 0; i < clean.length; i++) sum += clean[i];
      const mean = sum / clean.length;

      let sqSum = 0;
      for (let i = 0; i < clean.length; i++) {
        const eps = clean[i] - mean;
        sqSum += eps * eps;
      }
      const sampleVariance = sqSum / Math.max(1, clean.length - 1);
      const longTermVariance = omega / (1 - persistence);

      let variance = Math.max(sampleVariance, longTermVariance * 0.1, 1e-8);
      for (let i = 0; i < clean.length; i++) {
        const eps = clean[i] - mean;
        variance = omega + alpha * (eps * eps) + beta * variance;
      }

      const safeHorizon = (Number.isFinite(horizonDays) && horizonDays > 0) ? horizonDays : 30;
      const dailyVol = Math.sqrt(Math.max(variance, 1e-8));
      const annualizedVol = dailyVol * SQRT_DAYS_PER_YEAR;

      const horizonVariance = Math.max(
        1e-8,
        longTermVariance + Math.pow(persistence, safeHorizon) * (variance - longTermVariance)
      );
      const forecastAnnualizedVol = Math.sqrt(horizonVariance) * SQRT_DAYS_PER_YEAR;
      const annualPct = Number((annualizedVol * 100).toFixed(2));
      const forecastAnnualPct = Number((forecastAnnualizedVol * 100).toFixed(2));

      return {
        dailyVolPct: Number((dailyVol * 100).toFixed(3)),
        annualizedVolPct: annualPct,
        annualVolPct: annualPct,
        forecastAnnualizedVolPct: forecastAnnualPct,
        currentVol: Number(annualizedVol.toFixed(4)),
        forecastVol: Number(forecastAnnualizedVol.toFixed(4)),
        persistence: Number(persistence.toFixed(4))
      };
    }
  }

  /**
   * 3. ARIMA + Kalman-Smoothed Exponential Trend Multi-Horizon Price Predictor
   * Forecasts 1D, 3D, 7D, 30D forward prices with log-normal uncertainty bands.
   */
  class ARIMAPredictor {
    constructor() {
      // Log-price variance (~1e-4 daily return var) and measurement noise (~5e-5 jitter)
      this.kalman = new KalmanFilter1D(1e-4, 5e-5);
      this.garch = new GARCHModel();
    }

    forecast(historicalPrices, currentRate) {
      const cleanPrices = Array.isArray(historicalPrices)
        ? historicalPrices.map(Number).filter(p => Number.isFinite(p) && p > 0)
        : [];
      const cur = Number(currentRate);
      const base = (Number.isFinite(cur) && cur > 0)
        ? cur
        : (cleanPrices.length ? cleanPrices[cleanPrices.length - 1] : null);

      if (base === null) {
        return {
          fc1d: null,
          fc1dBand: null,
          fc3d: null,
          fc3dBand: null,
          fc7d: null,
          fc7dBand: null,
          fc30d: null,
          fc30dBand: null,
          trend: "neutral",
          driftPct: 0,
          confidence: 0,
          volatility: this.garch.fitAndForecast([]),
          valid: false
        };
      }

      if (cleanPrices.length < 5) {
        const volData = this.garch.fitAndForecast([]);
        const dailyVol = volData.dailyVolPct / 100;
        const roundedBase = Math.round(base);
        const flatBand = (days) => {
          const sigmaH = dailyVol * Math.sqrt(days) * 1.645;
          return [
            Math.max(1, Math.round(base * Math.exp(-sigmaH))),
            Math.round(base * Math.exp(sigmaH))
          ];
        };
        return {
          fc1d: roundedBase,
          fc1dBand: flatBand(1),
          fc3d: roundedBase,
          fc3dBand: flatBand(3),
          fc7d: roundedBase,
          fc7dBand: flatBand(7),
          fc30d: roundedBase,
          fc30dBand: flatBand(30),
          trend: "neutral",
          driftPct: 0,
          confidence: 0.35,
          volatility: volData,
          valid: true
        };
      }

      // Raw log returns preserve true realized volatility for GARCH(1,1)
      const rawReturns = [];
      const logPrices = [];
      for (let i = 0; i < cleanPrices.length; i++) {
        if (cleanPrices[i] > 0) logPrices.push(Math.log(cleanPrices[i]));
        if (i > 0 && cleanPrices[i] > 0 && cleanPrices[i - 1] > 0) {
          const r = Math.log(cleanPrices[i] / cleanPrices[i - 1]);
          if (Number.isFinite(r)) rawReturns.push(r);
        }
      }

      // Kalman-smooth log prices to extract latent drift free of feed jitter
      const smoothedLog = this.kalman.filterSeries(logPrices);
      const smoothedReturns = [];
      for (let i = 1; i < smoothedLog.length; i++) {
        const r = smoothedLog[i] - smoothedLog[i - 1];
        if (Number.isFinite(r)) smoothedReturns.push(r);
      }

      // Volatility from GARCH on raw returns
      const volData = this.garch.fitAndForecast(rawReturns);
      const dailyVol = (Number.isFinite(volData.dailyVolPct) ? volData.dailyVolPct : (DEFAULT_ANNUAL_VOL / SQRT_DAYS_PER_YEAR * 100)) / 100;

      // EMA-weighted latent drift on Kalman-smoothed returns
      const driftSource = smoothedReturns.length ? smoothedReturns : rawReturns;
      let weightedDrift = 0;
      let totalWeight = 0;
      const lookback = Math.min(14, driftSource.length);
      for (let i = 0; i < lookback; i++) {
        const idx = driftSource.length - 1 - i;
        const w = Math.exp(-i / 4.0);
        weightedDrift += driftSource[idx] * w;
        totalWeight += w;
      }
      const rawDrift = totalWeight > 0 ? weightedDrift / totalWeight : 0;
      const drift = Math.max(-0.02, Math.min(0.02, Number.isFinite(rawDrift) ? rawDrift : 0));

      // Monotonic AR(1) geometric damped cumulative drift:
      // effDays(d) = (1 - phi^d) / (1 - phi), strictly increasing & bounded by 1/(1-phi).
      const phi = 0.90;
      const project = (days) => {
        const effDays = (1 - Math.pow(phi, days)) / (1 - phi);
        const expectedReturn = drift * effDays;
        const price = Math.round(base * Math.exp(expectedReturn));
        const sigmaH = dailyVol * Math.sqrt(days) * 1.645; // 90% log-normal confidence interval
        const lower = Math.max(1, Math.round(base * Math.exp(expectedReturn - sigmaH)));
        const upper = Math.round(base * Math.exp(expectedReturn + sigmaH));
        return {
          price,
          lower: Math.min(lower, price),
          upper: Math.max(upper, price)
        };
      };

      const p1 = project(1);
      const p3 = project(3);
      const p7 = project(7);
      const p30 = project(30);

      const trend = drift > 0.0005 ? "bullish" : (drift < -0.0005 ? "bearish" : "neutral");
      const confidence = Number(Math.min(0.92, Math.max(0.45, 0.50 + Math.min(30, cleanPrices.length) / 75)).toFixed(2));
      const smoothedRate = smoothedLog.length
        ? Number(Math.exp(smoothedLog[smoothedLog.length - 1]).toFixed(2))
        : base;

      return {
        fc1d: p1.price,
        fc1dBand: [p1.lower, p1.upper],
        fc3d: p3.price,
        fc3dBand: [p3.lower, p3.upper],
        fc7d: p7.price,
        fc7dBand: [p7.lower, p7.upper],
        fc30d: p30.price,
        fc30dBand: [p30.lower, p30.upper],
        trend,
        driftPct: Number((drift * 100).toFixed(3)),
        confidence,
        smoothedRate,
        volatility: volData,
        valid: true
      };
    }
  }

  /**
   * 4. Merton Jump Diffusion Monte Carlo Risk Simulator
   * Deterministic seeded simulation of N 1-day trajectories:
   * S_1 = S_0 * exp((-0.5*sigma^2 - lambda*kappa) + sigma*Z + sum_{k=1}^{N} Y_k)
   * Yields reproducible 1D 95% & 99% VaR, Expected Shortfall (CVaR), and true
   * 5th/95th percentile range preserving negative jump skew.
   */
  class MonteCarloRiskEngine {
    static simulateVaR(currentPrice, dailyVol = 0.0102, numSimulations = 10000) {
      const price = Number(currentPrice);
      if (!Number.isFinite(price) || price <= 0) {
        return {
          var95Amount: 0,
          var95Pct: 0,
          var95Sovereign8g: 0,
          var99Amount: 0,
          cvar95Amount: 0,
          range95Lower: 0,
          range95Upper: 0,
          valid: false
        };
      }

      const vol = (Number.isFinite(dailyVol) && dailyVol >= 0) ? dailyVol : 0.0102;
      if (vol === 0) {
        const rounded = Math.round(price);
        return {
          var95Amount: 0,
          var95Pct: 0,
          var95Sovereign8g: 0,
          var99Amount: 0,
          cvar95Amount: 0,
          range95Lower: rounded,
          range95Upper: rounded
        };
      }
      const sims = (Number.isFinite(numSimulations) && numSimulations >= 1)
        ? Math.floor(numSimulations)
        : 10000;

      // Deterministic FNV-style seed derived from inputs so VaR never flickers
      let seed = 2166136261 >>> 0;
      seed = Math.imul(seed ^ (Math.round(price * 100) | 0), 16777619) >>> 0;
      seed = Math.imul(seed ^ (Math.round(vol * 1e6) | 0), 16777619) >>> 0;
      seed = Math.imul(seed ^ (sims | 0), 16777619) >>> 0;
      const rand = createSeededPRNG(seed);

      // Independent standard normal generator (Box-Muller with spare cache)
      let hasSpare = false;
      let spare = 0;
      const nextNormal = () => {
        if (hasSpare) {
          hasSpare = false;
          return spare;
        }
        const u1 = Math.max(1e-12, rand());
        const u2 = rand();
        const radius = Math.sqrt(-2.0 * Math.log(u1));
        const theta = 2.0 * Math.PI * u2;
        spare = radius * Math.sin(theta);
        hasSpare = true;
        return radius * Math.cos(theta);
      };

      const jumpIntensity = 0.05; // lambda: expected macro/geopolitical jumps per day
      const jumpMean = -0.015;    // mu_J: sudden gap down mean
      const jumpVol = 0.02;       // sigma_J: jump size std dev
      const expNegLambda = Math.exp(-jumpIntensity);

      // Independent Poisson(lambda) jump count generator (Knuth algorithm)
      const nextPoisson = () => {
        let k = 0;
        let p = 1.0;
        do {
          k++;
          p *= rand();
        } while (p > expNegLambda);
        return k - 1;
      };

      // Risk-neutral log drift: Itô correction (-0.5 * sigma^2) and jump compensator (-lambda * kappa)
      const jumpCompensator = Math.exp(jumpMean + 0.5 * jumpVol * jumpVol) - 1;
      const driftAdj = -0.5 * vol * vol - jumpIntensity * jumpCompensator;

      const paths = new Float64Array(sims);
      for (let i = 0; i < sims; i++) {
        const zDiff = nextNormal();
        const jumpCount = nextPoisson();
        let jumpSum = 0;
        for (let j = 0; j < jumpCount; j++) {
          const zJump = nextNormal(); // Independent normal draw per jump
          jumpSum += jumpMean + jumpVol * zJump;
        }
        paths[i] = price * Math.exp(driftAdj + vol * zDiff + jumpSum);
      }

      // Float64Array.sort sorts numerically ascending
      paths.sort();

      const p01Idx = Math.min(sims - 1, Math.floor(sims * 0.01));
      const p05Idx = Math.min(sims - 1, Math.floor(sims * 0.05));
      const p95Idx = Math.min(sims - 1, Math.floor(sims * 0.95));

      const val01 = paths[p01Idx];
      const val05 = paths[p05Idx];
      const val95 = paths[p95Idx];

      const var95 = Math.max(0, price - val05);
      const var99 = Math.max(0, price - val01);

      // Expected Shortfall (CVaR 95% - average loss beyond the 5th percentile)
      let cvarSum = 0;
      for (let j = 0; j <= p05Idx; j++) {
        cvarSum += (price - paths[j]);
      }
      const cvar95 = Math.max(var95, cvarSum / (p05Idx + 1));

      return {
        var95Amount: Math.round(var95),
        var95Pct: Number(((var95 / price) * 100).toFixed(2)),
        var95Sovereign8g: Math.round(var95 * 8),
        var99Amount: Math.round(var99),
        cvar95Amount: Math.round(cvar95),
        range95Lower: Math.round(val05),
        range95Upper: Math.round(val95)
      };
    }
  }

  /**
   * 5. Bayesian Multi-Source Consensus & Outlier Filter
   * Computes consensus rate with Modified Z-score glitch detection,
   * n=2 pairwise spread checks, and honest dispersion-adjusted confidence.
   */
  class BayesianConsensus {
    static compute(sources = {}) {
      if (!sources || typeof sources !== "object") {
        return {
          consensusRate: null,
          confidence: 0,
          valid: false,
          spreadPct: 0,
          disagreement: false,
          outliers: [],
          sourcesCount: 0
        };
      }

      const entries = Object.entries(sources)
        .map(([key, s]) => [key, s && Number(s.rate_22k)])
        .filter(([_, rate]) => Number.isFinite(rate) && rate > 0);

      if (!entries.length) {
        return {
          consensusRate: null,
          confidence: 0,
          valid: false,
          spreadPct: 0,
          disagreement: false,
          outliers: [],
          sourcesCount: 0
        };
      }

      const reliabilityMap = {
        livechennai: 0.45,
        goodreturns: 0.35,
        ibja: 0.20,
        bankbazaar: 0.15,
        moneycontrol: 0.10,
        policybazaar: 0.10
      };
      const weightOf = (key) => Object.prototype.hasOwnProperty.call(reliabilityMap, key)
        ? reliabilityMap[key]
        : 0.15;

      // Single uncorroborated source
      if (entries.length === 1) {
        return {
          consensusRate: Math.round(entries[0][1]),
          confidence: 60,
          valid: true,
          spreadPct: 0,
          disagreement: false,
          outliers: [],
          sourcesCount: 1
        };
      }

      // Pairwise check for n=2 (MAD/ModZ cannot isolate outliers with only 2 points)
      if (entries.length === 2) {
        const [k1, r1] = entries[0];
        const [k2, r2] = entries[1];
        const w1 = weightOf(k1);
        const w2 = weightOf(k2);
        const mid = (r1 + r2) / 2;
        const spread = Math.abs(r1 - r2) / mid;
        const spreadPct = Number((spread * 100).toFixed(2));

        if (spread > PAIRWISE_GLITCH_SPREAD_THRESHOLD) {
          const consensusRate = w1 > w2
            ? Math.round(r1)
            : (w2 > w1 ? Math.round(r2) : Math.round(mid));
          const outliers = w1 > w2 ? [k2] : (w2 > w1 ? [k1] : []);
          const confidence = Math.max(10, Math.min(35, Math.round(35 - spreadPct)));
          return {
            consensusRate,
            confidence,
            valid: false,
            spreadPct,
            disagreement: true,
            outliers,
            sourcesCount: 2
          };
        }

        const weightedConsensus = Math.round((r1 * w1 + r2 * w2) / (w1 + w2));
        const confidence = Math.max(45, Math.min(85, Math.round(85 - spreadPct * 12)));
        return {
          consensusRate: weightedConsensus,
          confidence,
          valid: true,
          spreadPct,
          disagreement: false,
          outliers: [],
          sourcesCount: 2
        };
      }

      // n >= 3: Median & MAD outlier rejection
      const sorted = entries.map(([_, r]) => r).sort((a, b) => a - b);
      const midIdx = Math.floor(sorted.length / 2);
      const median = sorted.length % 2 === 0
        ? (sorted[midIdx - 1] + sorted[midIdx]) / 2
        : sorted[midIdx];

      const absDevs = sorted.map(r => Math.abs(r - median)).sort((a, b) => a - b);
      const mad = absDevs.length % 2 === 0
        ? (absDevs[midIdx - 1] + absDevs[midIdx]) / 2
        : absDevs[midIdx];

      let weightedSum = 0;
      let totalWeight = 0;
      const inliers = [];
      const outliers = [];

      entries.forEach(([key, rate]) => {
        const diff = Math.abs(rate - median);
        let isOutlier = false;
        if (mad > 0) {
          const modZ = (0.6745 * diff) / mad;
          isOutlier = modZ > 3.5 || (diff / median) > 0.05;
        } else {
          // When majority agrees identically (MAD=0), any deviation > 1.5% is an outlier
          isOutlier = (diff / median) > 0.015;
        }

        if (isOutlier) {
          outliers.push(key);
        } else {
          const w = weightOf(key);
          weightedSum += rate * w;
          totalWeight += w;
          inliers.push(rate);
        }
      });

      const consensus = totalWeight > 0 ? Math.round(weightedSum / totalWeight) : Math.round(median);
      const minInlier = inliers.length ? Math.min(...inliers) : sorted[0];
      const maxInlier = inliers.length ? Math.max(...inliers) : sorted[sorted.length - 1];
      const spreadPct = consensus > 0
        ? Number((((maxInlier - minInlier) / consensus) * 100).toFixed(2))
        : 0;
      const disagreement = inliers.length === 0 || spreadPct > PAIRWISE_GLITCH_SPREAD_THRESHOLD * 100;

      // Honest confidence based on agreeing source count, dispersion, and rejected fraction
      let confidence;
      if (inliers.length <= 1) {
        confidence = 55;
      } else if (inliers.length === 2) {
        confidence = 85;
      } else {
        confidence = Math.min(100, 92 + (inliers.length - 3) * 4);
      }

      const dispersionPenalty = Math.round(spreadPct * 12);
      const outlierPenalty = Math.round((outliers.length / entries.length) * 15);
      confidence = Math.max(0, Math.min(100, confidence - dispersionPenalty - outlierPenalty));
      if (disagreement) {
        confidence = Math.min(confidence, 40);
      }

      return {
        consensusRate: consensus,
        confidence,
        valid: !disagreement,
        spreadPct,
        disagreement,
        outliers,
        sourcesCount: entries.length
      };
    }
  }

  /**
   * 6. Optimal Purchase Timing Policy Engine
   * Evaluates RSI, Momentum (%), 1D 95% VaR risk (₹/g), and 7D forecast
   * using continuous ramps and deadbands to prevent ±₹1 threshold flips.
   *
   * @param {number} currentRate - Current 22K rate in ₹/g
   * @param {number} rsiVal      - RSI(14) in [0, 100]
   * @param {number} momentumPct - Momentum / drift in percentage points (e.g., -1.2 means -1.2%)
   * @param {number} varRisk     - 1-day 95% VaR amount in ₹/g
   * @param {number} forecast7d  - 7-day forward price forecast in ₹/g
   */
  class PurchaseTimingAdvisor {
    static advise(currentRate, rsiVal, momentumPct, varRisk, forecast7d) {
      const rate = Number(currentRate);
      if (!Number.isFinite(rate) || rate <= 0) {
        return {
          score: 50,
          action: "HOLD",
          hint: "Insufficient price data to evaluate purchase timing.",
          varPct: 0
        };
      }

      let score = 50; // Neutral start

      const toFiniteNum = v => (v === null || v === undefined || typeof v === "boolean" || (typeof v === "string" && v.trim() === "")) ? NaN : Number(v);

      // 1. RSI evaluation (smooth linear ramp outside 45..55 deadband)
      let rsiDelta = 0;
      const rsi = toFiniteNum(rsiVal);
      if (Number.isFinite(rsi)) {
        if (rsi <= 30) rsiDelta = 25;
        else if (rsi < 45) rsiDelta = Math.round(((45 - rsi) / 15) * 25);
        else if (rsi >= 70) rsiDelta = -25;
        else if (rsi > 55) rsiDelta = -Math.round(((rsi - 55) / 15) * 25);
      }
      score += rsiDelta;

      // 2. Momentum evaluation (percentage points, smooth ramp outside ±0.15% deadband)
      let momentumDelta = 0;
      const mom = toFiniteNum(momentumPct);
      if (Number.isFinite(mom)) {
        if (mom <= -1.0) momentumDelta = 15;
        else if (mom < -0.15) momentumDelta = Math.round(((-mom - 0.15) / 0.85) * 15);
        else if (mom >= 1.2) momentumDelta = -15;
        else if (mom > 0.15) momentumDelta = -Math.round(((mom - 0.15) / 1.05) * 15);
      }
      score += momentumDelta;

      // 3. Tail-risk evaluation from 1D 95% VaR (₹/g converted to % of spot)
      let varDelta = 0;
      let varPct = 0;
      const risk = toFiniteNum(varRisk);
      if (Number.isFinite(risk) && risk >= 0) {
        varPct = (risk / rate) * 100;
        if (varPct <= 1.2) varDelta = 5;
        else if (varPct <= 2.2) varDelta = 0;
        else if (varPct <= 3.5) varDelta = -Math.round(((varPct - 2.2) / 1.3) * 10);
        else varDelta = -15;
      }
      score += varDelta;

      // 4. 7D Forward forecast with ±0.25% deadband (prevents ±₹1 flipping score by 20pts)
      let forecastDelta = 0;
      const fc7 = toFiniteNum(forecast7d);
      if (Number.isFinite(fc7) && fc7 > 0) {
        const fcDeltaPct = ((fc7 - rate) / rate) * 100;
        if (fcDeltaPct >= 1.0) forecastDelta = 10;
        else if (fcDeltaPct >= 0.25) forecastDelta = Math.round(((fcDeltaPct - 0.25) / 0.75) * 10);
        else if (fcDeltaPct <= -1.0) forecastDelta = -10;
        else if (fcDeltaPct <= -0.25) forecastDelta = -Math.round(((-fcDeltaPct - 0.25) / 0.75) * 10);
      }
      score += forecastDelta;

      score = Math.max(0, Math.min(100, Math.round(score)));

      let action = "HOLD";
      let hint = "Market in balanced consolidation; accumulate systematically.";

      if (score >= 70) {
        action = "ACCUMULATE ON DIP";
        hint = varPct > 2.2
          ? "Oversold entry window detected, though elevated VaR suggests staggering purchases."
          : "Technical indicators show oversold conditions. High-probability entry window.";
      } else if (score <= 35) {
        action = "DEFER PURCHASE";
        hint = varDelta <= -10
          ? "Elevated downside tail risk (VaR). Defer bulk buying until volatility cools."
          : "Market exhibiting extended run. Wait for next intraday fix consolidation.";
      }

      return {
        score,
        action,
        hint,
        varPct: Number(varPct.toFixed(2))
      };
    }
  }

  return {
    KalmanFilter1D,
    GARCHModel,
    ARIMAPredictor,
    MonteCarloRiskEngine,
    BayesianConsensus,
    PurchaseTimingAdvisor
  };
});
