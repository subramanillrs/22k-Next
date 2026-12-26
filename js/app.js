/**
 * ============================================================================
 * CHENNAI 22K GOLD NEXT: MAIN APPLICATION CONTROLLER
 * 4-Tab Architecture, Live Terminal, ML Forecasts, Interactive Spline Charts,
 * Jewellery Bill Auditor, Old Gold Melt, 11-Mo Scheme vs SIP, Portfolio Ledger
 * ============================================================================
 */

(function() {
  "use strict";

  // Central Application State
  const state = {
    activeTab: "market",
    theme: "light",
    live: null,
    history: [],
    quant: null,
    activeRange: "30",
    chartMode: "spline",
    scrubIndex: -1,
    alerts: [],
    portfolioLots: [],
    language: "en",
    heroWeight: 8
  };
  const LIVE_ACTIVE_POLL_INTERVAL_MS = 60_000;
  const LIVE_IDLE_POLL_INTERVAL_MS = 15 * 60_000;
  const VALID_TABS = new Set(["market", "analytics", "calc", "schemes"]);

  const modalState = {
    openSheets: [],
    prevOverflow: "",
    prevScrollY: 0,
    prevBgState: [],
    returnFocus: new WeakMap()
  };

  function getModalBackground() {
    return [
      document.querySelector(".masthead"),
      document.querySelector(".views-viewport"),
      document.querySelector(".bottom-dock")
    ].filter(Boolean);
  }

  function isTopModalSheet(sheet) {
    return modalState.openSheets.length > 0 && modalState.openSheets[modalState.openSheets.length - 1] === sheet;
  }

  function enterModalA11y(sheet, triggerEl, initialFocusEl) {
    if (!sheet) return;
    if (!modalState.openSheets.includes(sheet)) {
      if (modalState.openSheets.length === 0) {
        modalState.prevOverflow = document.body.style.overflow;
        modalState.prevScrollY = window.scrollY || window.pageYOffset || 0;
        const bg = getModalBackground();
        modalState.prevBgState = bg.map(el => ({
          el,
          inert: el.inert,
          ariaHidden: el.getAttribute("aria-hidden")
        }));
        document.body.style.overflow = "hidden";
        bg.forEach(el => {
          el.inert = true;
          el.setAttribute("aria-hidden", "true");
        });
      } else {
        const lower = modalState.openSheets[modalState.openSheets.length - 1];
        lower.inert = true;
        lower.setAttribute("aria-hidden", "true");
      }
      modalState.openSheets.push(sheet);
      modalState.returnFocus.set(sheet, triggerEl || document.activeElement);
    }
    sheet.style.zIndex = String(80 + modalState.openSheets.length);
    const backdrop = $("sheetBackdrop");
    if (backdrop) {
      backdrop.setAttribute("aria-hidden", "true");
      backdrop.classList.add("active");
    }
    sheet.inert = false;
    sheet.setAttribute("aria-hidden", "false");
    sheet.classList.add("active");
    if (initialFocusEl && typeof initialFocusEl.focus === "function") {
      initialFocusEl.focus();
    }
  }

  function exitModalA11y(sheet) {
    if (!sheet) return;
    sheet.classList.remove("active");
    sheet.inert = true;
    sheet.setAttribute("aria-hidden", "true");
    sheet.style.zIndex = "";
    const idx = modalState.openSheets.indexOf(sheet);
    if (idx !== -1) modalState.openSheets.splice(idx, 1);
    const backdrop = $("sheetBackdrop");
    if (modalState.openSheets.length === 0) {
      if (backdrop) backdrop.classList.remove("active");
      modalState.prevBgState.forEach(({ el, inert, ariaHidden }) => {
        el.inert = inert;
        if (ariaHidden === null) el.removeAttribute("aria-hidden");
        else el.setAttribute("aria-hidden", ariaHidden);
      });
      modalState.prevBgState = [];
      document.body.style.overflow = modalState.prevOverflow;
      window.scrollTo(0, modalState.prevScrollY);
    } else {
      const nextTop = modalState.openSheets[modalState.openSheets.length - 1];
      nextTop.inert = false;
      nextTop.setAttribute("aria-hidden", "false");
    }
    const ret = modalState.returnFocus.get(sheet);
    modalState.returnFocus.delete(sheet);
    if (ret && ret.isConnected && !ret.closest("[inert]") && typeof ret.focus === "function") {
      ret.focus();
    }
  }

  function trapSheetFocus(sheet, event) {
    if (!sheet || event.key !== "Tab") return;
    const focusable = Array.from(sheet.querySelectorAll(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )).filter(el => el.getClientRects().length > 0);
    if (!focusable.length) {
      event.preventDefault();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && (document.activeElement === first || !sheet.contains(document.activeElement))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (document.activeElement === last || !sheet.contains(document.activeElement))) {
      event.preventDefault();
      first.focus();
    }
  }

  function numOr(el, fallback) {
    if (!el) return fallback;
    const raw = parseFloat(el.value);
    return Number.isFinite(raw) ? raw : fallback;
  }

  function isSafeWorkerUrl(url) {
    try {
      const u = new URL(url);
      if (u.protocol === "https:") return true;
      return u.protocol === "http:" && (u.hostname === "localhost" || u.hostname === "127.0.0.1");
    } catch (_) {
      return false;
    }
  }

  function canonicalShareUrl() {
    try {
      const u = new URL(window.location.href);
      return (u.protocol === "http:" || u.protocol === "https:") ? `${u.origin}${u.pathname}` : "";
    } catch (_) {
      return "";
    }
  }

  function parseLocalDateMs(dStr) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dStr || ""));
    if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime();
    const parsed = Date.parse(dStr);
    return Number.isFinite(parsed) ? parsed : NaN;
  }

  function liveTimestampMs(obj) {
    if (!obj || typeof obj !== "object") return NaN;
    const ts = obj.last_checked_at || obj.last_checked || obj.verified_at || obj.timestamp || obj.updated_at;
    if (ts) {
      const ms = Date.parse(ts);
      if (Number.isFinite(ms)) return ms;
    }
    if (obj.date) {
      const t = String(obj.time || "00:00").slice(0, 5);
      const ms = Date.parse(`${obj.date}T${t}:00+05:30`);
      if (Number.isFinite(ms)) return ms;
    }
    return NaN;
  }

  async function fetchWithTimeout(url, options = {}, timeoutMs = 5000) {
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      return await fetch(url, { ...options, signal: ctrl.signal });
    } finally {
      window.clearTimeout(timer);
    }
  }

  function showInlineError(msg) {
    let banner = $("inlineErrorBanner");
    if (!banner) {
      banner = document.createElement("div");
      banner.id = "inlineErrorBanner";
      banner.className = "inline-error-banner";
      banner.setAttribute("role", "alert");
      const text = document.createElement("span");
      text.id = "inlineErrorText";
      const dismiss = document.createElement("button");
      dismiss.type = "button";
      dismiss.setAttribute("aria-label", "Dismiss error");
      dismiss.textContent = "✕";
      dismiss.onclick = () => banner.remove();
      banner.appendChild(text);
      banner.appendChild(dismiss);
      const host = document.querySelector(".views-viewport") || document.body;
      host.prepend(banner);
    }
    const textEl = $("inlineErrorText");
    if (textEl) textEl.textContent = msg;
  }

  const $ = id => document.getElementById(id);
  const $$ = sel => document.querySelectorAll(sel);

  function isValidGoldRate(value) {
    const rate = Number(value);
    return Number.isInteger(rate) && rate >= 5000 && rate <= 50000;
  }

  function currentMarketRate() {
    return state.live && isValidGoldRate(state.live.rate_22k)
      ? Number(state.live.rate_22k)
      : null;
  }

  function formatMoney(n) {
    const val = Math.round(Number(n) || 0);
    return (val < 0 ? "-₹" : "₹") + Math.abs(val).toLocaleString("en-IN");
  }

  function dateText(dStr) {
    if (!dStr) return "—";
    try {
      const parts = dStr.split("-");
      if (parts.length === 3) {
        const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
        return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
      }
      return dStr;
    } catch (_) {
      return dStr;
    }
  }

  function timeText(tStr) {
    if (!tStr) return "—";
    const parts = tStr.split(":");
    if (parts.length >= 2) {
      let hr = parseInt(parts[0], 10);
      const min = parts[1];
      const ampm = hr >= 12 ? "PM" : "AM";
      hr = hr % 12 || 12;
      return `${hr}:${min} ${ampm}`;
    }
    return tStr;
  }

  function checkedAtText(timestamp) {
    const checkedAt = timestamp ? Date.parse(timestamp) : NaN;
    if (!Number.isFinite(checkedAt)) return "";
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit"
    }).format(new Date(checkedAt));
  }

  function todayISTDateStr() {
    try {
      const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit"
      }).formatToParts(new Date());
      const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
      return `${values.year}-${values.month}-${values.day}`;
    } catch (_) {
      return new Date().toISOString().slice(0, 10);
    }
  }

  function escapeHTML(value) {
    if (typeof GoldLocalTools !== "undefined") return GoldLocalTools.escapeHtml(value);
    return String(value == null ? "" : value).replace(/[&<>\"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" })[ch]);
  }

  let toastTimer = null;
  function showToast(msg) {
    let t = $("globalToast");
    if (!t) {
      t = document.createElement("div");
      t.id = "globalToast";
      t.className = "app-toast";
      t.setAttribute("role", "status");
      t.setAttribute("aria-live", "polite");
      t.setAttribute("aria-atomic", "true");
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.classList.add("show");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      t.classList.remove("show");
    }, 2200);
  }

  // ==========================================================================
  // 1. THEME TOGGLE & LIVE MARKET MOOD ('oled' Dark AMOLED <-> 'light')
  // ==========================================================================
  function syncMetaThemeColor() {
    const metaLight = document.querySelector('meta[name="theme-color"][media*="light"]');
    const metaDark = document.querySelector('meta[name="theme-color"][media*="dark"]');
    const active = state.theme === "light" ? "light" : "oled";
    const mood = state.mood || "mood-flat";
    const palette = {
      oled: { "mood-up": "#072922", "mood-flat": "#1b1f27", "mood-down": "#2d1419" },
      light: { "mood-up": "#d1f2e6", "mood-flat": "#eef0f4", "mood-down": "#fce0e5" }
    };
    const color = (palette[active] && palette[active][mood]) || palette[active]["mood-flat"];
    if (metaLight) metaLight.setAttribute("content", color);
    if (metaDark) metaDark.setAttribute("content", color);
  }

  function applyMarketMood(chg) {
    const root = document.documentElement;
    const n = Number(chg) || 0;
    const mood = n > 0 ? "mood-up" : (n < 0 ? "mood-down" : "mood-flat");
    if (state.mood === mood && root.classList.contains(mood)) return;
    root.classList.remove("mood-up", "mood-flat", "mood-down");
    root.classList.add(mood);
    state.mood = mood;
    syncMetaThemeColor();
    if (state.activeTab === "analytics" && state.history && state.history.length > 1) {
      renderInteractiveChart();
    }
  }

  function initTheme() {
    const root = document.documentElement;
    if (!root.classList.contains("mood-up") && !root.classList.contains("mood-down")) {
      root.classList.add("mood-flat");
      state.mood = "mood-flat";
    }

    function applyTheme(theme) {
      const active = (theme === "light") ? "light" : "oled";
      root.setAttribute("data-theme", active);
      state.theme = active;
      try { localStorage.setItem("gold_theme_next", active); } catch (_) {}
      syncMetaThemeColor();

      if (state.activeTab === "analytics") renderInteractiveChart();
      renderHomeChart();
      return active;
    }

    let saved = "oled";
    try {
      const visualVersion = localStorage.getItem("gold_theme_next_visual");
      saved = visualVersion === "live-mood-13r-v48"
        ? (localStorage.getItem("gold_theme_next") || "oled")
        : "oled";
      localStorage.setItem("gold_theme_next_visual", "live-mood-13r-v48");
    } catch (_) {}
    applyTheme(saved);

    const btn = $("themeToggleBtn");
    if (btn) {
      btn.onclick = () => {
        if (typeof GoldAudio !== "undefined" && GoldAudio.haptic) GoldAudio.haptic(10);
        const current = root.getAttribute("data-theme") || "oled";
        const next = current === "light" ? "oled" : "light";
        applyTheme(next);
        showToast(next === "light" ? "Light Mode" : "Dark AMOLED Mode");
      };
    }
  }

  function renderHeroQuote(live) {
    const src = live || state.live;
    if (!src) return;
    const r22 = Number(src.rate_22k);
    if (!isValidGoldRate(r22)) return;
    const weight = [1, 8, 10].includes(Number(state.heroWeight)) ? Number(state.heroWeight) : 8;
    const chg = Number(src.change || 0);
    applyMarketMood(chg);
    renderHomeChart();

    const labelMap = {
      1: "1g · 22K Hallmark",
      8: "1 Sovereign · 8g Hallmark",
      10: "10g · 22K Hallmark"
    };
    const subLabelMap = {
      1: "One sovereign (8g)",
      8: "Rate per gram",
      10: "Rate per gram"
    };
    if ($("heroWeightLabel")) $("heroWeightLabel").textContent = labelMap[weight];
    if ($("hero8Price")) $("hero8Price").textContent = "₹" + Math.round(r22 * weight).toLocaleString("en-IN");
    if ($("heroSubRateLabel")) $("heroSubRateLabel").textContent = subLabelMap[weight];
    if ($("hero1Rate")) {
      $("hero1Rate").textContent = weight === 1
        ? "₹" + Math.round(r22 * 8).toLocaleString("en-IN") + "/8g"
        : "₹" + r22.toLocaleString("en-IN") + "/g";
    }
    const badgeEl = $("heroChangeBadge");
    const pillEl = $("heroDeltaPill");
    const d = Math.round(chg * weight);
    const todayKey = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
    const dateStr = String(src.date || "").slice(0, 10);
    const suffix = dateStr && dateStr === todayKey ? "today" : "vs prev";
    const dFmt = Math.abs(d).toLocaleString("en-IN");
    const tone = chg > 0 ? "up" : (chg < 0 ? "down" : "same");
    if (pillEl) pillEl.className = "delta-pill " + tone;
    if (badgeEl) {
      badgeEl.textContent = chg > 0 ? `▲ +₹${dFmt} ${suffix}` : (chg < 0 ? `▼ -₹${dFmt} ${suffix}` : "● Unchanged");
    }
  }

  function initHeroWeightSwitcher() {
    const buttons = document.querySelectorAll(".hero-weight-btn[data-hero-weight]");
    if (!buttons.length) return;
    let saved = 8;
    try {
      const raw = Number(localStorage.getItem("gold_hero_weight_next"));
      if ([1, 8, 10].includes(raw)) saved = raw;
    } catch (_) {}
    state.heroWeight = saved;

    const syncButtons = () => {
      buttons.forEach(btn => {
        const w = Number(btn.getAttribute("data-hero-weight"));
        const active = w === state.heroWeight;
        btn.classList.toggle("active", active);
        btn.setAttribute("aria-pressed", active ? "true" : "false");
      });
    };
    syncButtons();

    buttons.forEach(btn => {
      btn.addEventListener("click", () => {
        const w = Number(btn.getAttribute("data-hero-weight"));
        if (![1, 8, 10].includes(w)) return;
        if (typeof GoldAudio !== "undefined" && GoldAudio.haptic) GoldAudio.haptic(8);
        state.heroWeight = w;
        try { localStorage.setItem("gold_hero_weight_next", String(w)); } catch (_) {}
        syncButtons();
        renderHeroQuote();
      });
    });
  }

  // ==========================================================================
  // 2. 4-TAB NAVIGATION ROUTER
  // ==========================================================================
  function activateTab(target, { updateHash = true, scroll = true, haptic = true } = {}) {
    if (!VALID_TABS.has(target)) return;
    const tabs = $$(".tab-btn");
    const pages = $$(".view-page");
    const btn = Array.from(tabs).find(t => t.getAttribute("data-tab") === target);
    if (!btn) return;
    if (target === state.activeTab && btn.classList.contains("active")) return;

    endChartScrub();
    if (haptic && typeof GoldAudio !== "undefined" && GoldAudio.haptic) GoldAudio.haptic(8);

    tabs.forEach(t => {
      const isMatch = t === btn;
      t.classList.toggle("active", isMatch);
      if (isMatch) t.setAttribute("aria-current", "page");
      else t.removeAttribute("aria-current");
    });
    pages.forEach(p => {
      p.classList.toggle("active", p.id === `view-${target}`);
    });

    state.activeTab = target;
    if (updateHash && window.location.hash !== `#${target}`) {
      try { window.history.replaceState(null, "", `#${target}`); } catch (_) {}
    }
    if (scroll) window.scrollTo({ top: 0, behavior: "smooth" });

    if (target === "analytics") {
      setTimeout(() => {
        renderAnalyticsView();
        renderInteractiveChart();
      }, 40);
    } else if (target === "calc") {
      setTimeout(calculate, 40);
    } else if (target === "schemes") {
      setTimeout(() => {
        calculateGoldSchemeVsSip();
        renderPortfolio();
      }, 40);
    }
  }

  function initNavigation() {
    const tabs = $$(".tab-btn");
    const domActive = Array.from(tabs).find(t => t.classList.contains("active"));
    const domTab = domActive && domActive.getAttribute("data-tab");
    if (domTab && VALID_TABS.has(domTab)) state.activeTab = domTab;
    tabs.forEach(btn => {
      btn.onclick = () => {
        const target = btn.getAttribute("data-tab");
        if (!target || target === state.activeTab) return;
        activateTab(target);
      };
    });

    const routeFromHash = () => {
      const raw = String(window.location.hash || "").replace(/^#/, "").trim();
      if (VALID_TABS.has(raw) && raw !== state.activeTab) {
        activateTab(raw, { updateHash: false, scroll: false, haptic: false });
      }
    };
    routeFromHash();
    window.addEventListener("hashchange", routeFromHash);
  }

  // ==========================================================================
  // 3. DATA HYDRATION & REPOSITORIES
  // ==========================================================================
  async function loadMarketData({ hydrateBootstrap = true } = {}) {
    // 1. Instant bootstrap pre-bake payload
    const bootEl = hydrateBootstrap && ($("gold-bootstrap") || $("bootstrapPayload"));
    if (bootEl && bootEl.textContent.trim()) {
      try {
        const boot = JSON.parse(bootEl.textContent);
        if (boot && boot.live && isValidGoldRate(boot.live.rate_22k)) {
          hydrateWithData(boot);
        }
      } catch (e) {
        console.warn("Bootstrap JSON parse:", e);
      }
    }

    // 2. Parallel network hydration for live + history
    const [, histOutcome] = await Promise.allSettled([
      refreshLiveData(),
      (async () => {
        const resHist = await fetchWithTimeout(`data/history.json?_v=${Date.now()}`, { cache: "no-store" }, 5000);
        if (!resHist.ok) throw new Error(`HTTP ${resHist.status}`);
        return resHist.json();
      })()
    ]);

    if (histOutcome.status === "fulfilled" && Array.isArray(histOutcome.value)) {
      state.history = histOutcome.value;
      if (state.live) updateDailySnapshot(state.live);
      renderAnalyticsView();
      if (state.activeTab === "analytics") renderInteractiveChart();
      renderHistoryTable();
      renderHomeChart();
      updateHomeGlance();
    } else if (histOutcome.status === "rejected") {
      console.warn("History fetch:", histOutcome.reason);
      if (!state.history.length) renderHistoryTable();
    }
  }

  let liveRefreshPromise = null;
  const ALLOWED_FAST_FIELDS = [
    "date", "time", "session", "previous_close_22k",
    "rate_changed_observed_at", "last_checked_at", "last_verified_at",
    "verification_status", "ibja"
  ];

  function refreshLiveData({ showFeedback = false } = {}) {
    if (liveRefreshPromise) return liveRefreshPromise;
    liveRefreshPromise = (async () => {
      const refreshBtn = showFeedback ? $("refreshPriceBtn") : null;
      if (refreshBtn) {
        refreshBtn.disabled = true;
        refreshBtn.setAttribute("aria-busy", "true");
        refreshBtn.classList.add("is-refreshing");
      }
      try {
        let live = state.live ? { ...state.live } : {};
        let baseTs = liveTimestampMs(live);
        let feedFetched = false;
        try {
          const res = await fetchWithTimeout(`data/live.json?_v=${Date.now()}`, { cache: "no-store" }, 5000);
          if (res.ok) {
            const published = await res.json();
            if (published && isValidGoldRate(published.rate_22k)) {
              const pubTs = liveTimestampMs(published);
              if (!Number.isFinite(baseTs) || !Number.isFinite(pubTs) || pubTs >= baseTs) {
                const prevRate = live.rate_22k;
                live = { ...published };
                if (live.verification_status === undefined && published.rate_22k === prevRate) {
                  live.verification_status = "confirmed";
                }
                baseTs = pubTs;
              }
              feedFetched = true;
            } else {
              console.warn("Published live feed contains no valid 22K rate");
            }
          }
        } catch (staticError) {
          console.warn("Published live feed unavailable:", staticError);
        }

        const rawWorkerUrl = typeof window.GOLD_LIVE_WORKER_URL === "string"
          ? window.GOLD_LIVE_WORKER_URL.trim()
          : "";
        const workerUrl = rawWorkerUrl && isSafeWorkerUrl(rawWorkerUrl) ? rawWorkerUrl : "";
        if (rawWorkerUrl && !workerUrl) {
          console.warn("Ignoring unsafe GOLD_LIVE_WORKER_URL:", rawWorkerUrl);
        }
        if (workerUrl) {
          try {
            const fastRes = await fetchWithTimeout(`${workerUrl.replace(/\/$/, "")}?_v=${Date.now()}`, {
              cache: "no-store"
            }, 5000);
            if (fastRes.ok) {
              const fast = await fastRes.json();
              const rate = Number(fast && fast.rate_22k);
              const fastTs = liveTimestampMs(fast);
              const isNewerOrUnknown = !Number.isFinite(baseTs) || !Number.isFinite(fastTs) || fastTs >= baseTs;
              if (fast && isNewerOrUnknown && ["confirmed", "pending", "unavailable"].includes(fast.verification_status)) {
                live.verification_status = fast.verification_status;
                if (fast.last_checked_at) live.last_checked_at = fast.last_checked_at;
                feedFetched = true;
              }
              if (fast && isNewerOrUnknown && fast.verification_status === "confirmed" && Number.isInteger(rate) && rate >= 5000 && rate <= 50000) {
                ALLOWED_FAST_FIELDS.forEach(k => {
                  if (fast[k] !== undefined) live[k] = fast[k];
                });
                live.rate_22k = rate;
                live.rate_8g = Number(fast.rate_8g) || rate * 8;
                live.rate_24k = Number(fast.rate_24k) || Number(live.rate_24k) || Math.round(rate * 24 / 22);
                if (isValidGoldRate(live.previous_close_22k)) {
                  live.change = rate - Number(live.previous_close_22k);
                } else if (Number.isFinite(Number(fast.change)) && isValidGoldRate(fast.previous_close_22k)) {
                  live.change = Number(fast.change);
                }
                feedFetched = true;
              }
            } else {
              live.verification_status = "unavailable";
            }
          } catch (workerError) {
            console.warn("Minute price check unavailable; using published feed:", workerError);
            live.verification_status = "unavailable";
          }
        }

        const validLiveRate = isValidGoldRate(live.rate_22k);
        const shouldRender = feedFetched || (workerUrl && live.verification_status === "unavailable");
        if (shouldRender && validLiveRate) {
          state.live = live;
          renderMarketView(live);
          checkTargetPrice(live);
          if (showFeedback) showToast("Latest price data refreshed");
        } else if (showFeedback) {
          showToast("Price refresh failed; showing last available rate");
        }
      } catch (e) {
        console.warn("Live fetch:", e);
        if (showFeedback) showToast("Offline; showing last available rate");
      } finally {
        liveRefreshPromise = null;
        if (refreshBtn) {
          refreshBtn.disabled = false;
          refreshBtn.removeAttribute("aria-busy");
          refreshBtn.classList.remove("is-refreshing");
        }
      }
    })();
    return liveRefreshPromise;
  }

  function initLiveRefresh() {
    const refreshBtn = $("refreshPriceBtn");
    if (refreshBtn) refreshBtn.onclick = () => refreshLiveData({ showFeedback: true });

    updateFeedFreshness();
    window.setInterval(updateFeedFreshness, 30_000);

    let livePollTimer = null;
    const scheduleNextPoll = () => {
      if (livePollTimer !== null) window.clearTimeout(livePollTimer);
      livePollTimer = null;
      if (document.visibilityState !== "visible") return;

      const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Kolkata",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23"
      }).formatToParts(new Date());
      const clock = Object.fromEntries(parts.map(part => [part.type, part.value]));
      const minuteOfDay = Number(clock.hour) * 60 + Number(clock.minute) + Number(clock.second) / 60;
      const inMorningFixWindow = minuteOfDay >= 450 && minuteOfDay < 750;
      const inEveningFixWindow = minuteOfDay >= 930 && minuteOfDay < 1350;
      let delay = LIVE_ACTIVE_POLL_INTERVAL_MS;

      if (!inMorningFixWindow && !inEveningFixWindow) {
        const nextWindowStart = minuteOfDay < 450 ? 450 : minuteOfDay < 930 ? 930 : 1890;
        const timeUntilNextWindow = Math.max(1_000, (nextWindowStart - minuteOfDay) * 60_000);
        delay = Math.min(LIVE_IDLE_POLL_INTERVAL_MS, timeUntilNextWindow);
      }

      livePollTimer = window.setTimeout(() => {
        livePollTimer = null;
        refreshLiveData().finally(scheduleNextPoll);
      }, delay);
    };

    scheduleNextPoll();

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") {
        refreshLiveData();
        scheduleNextPoll();
      } else if (livePollTimer !== null) {
        window.clearTimeout(livePollTimer);
        livePollTimer = null;
      }
    });
  }

  function hydrateWithData(payload) {
    if (payload.live && isValidGoldRate(payload.live.rate_22k)) {
      state.live = payload.live;
      renderMarketView(state.live);
      checkTargetPrice(state.live);
    }
    if (payload.history && payload.history.length) {
      state.history = payload.history;
      renderAnalyticsView();
      renderInteractiveChart();
      renderHistoryTable();
    }
    if (payload.quant) {
      state.quant = payload.quant;
    }
    if (state.live) updateDailySnapshot(state.live);
  }

  // ==========================================================================
  // 5. TAB 1: MARKET TERMINAL VIEW
  // ==========================================================================
  function renderMarketView(live) {
    if (!live) return;

    const r22 = Number(live.rate_22k);
    if (!isValidGoldRate(r22)) return;
    const rate8 = Number(live.rate_8g);
    const r8 = Number.isInteger(rate8) && rate8 > 0 ? rate8 : r22 * 8;
    const chg = Number.isFinite(Number(live.change)) ? Number(live.change) : 0;
    const dateStr = typeof live.date === "string" ? live.date : "";
    const timeStr = typeof live.time === "string" ? live.time.slice(0, 5) : "";
    const formattedTime = timeStr ? timeText(timeStr) : "Time unavailable";
    const quoteTimeLabel = live.rate_changed_observed_at && timeStr ? `Observed ${formattedTime}` : formattedTime;

    updateDailySnapshot(live);
    updateFeedFreshness();

    // Hero rates
    renderHeroQuote(live);
    const marketDate = $("marketDate");
    if (marketDate) {
      marketDate.textContent = dateStr ? dateText(dateStr) : "Date unavailable";
      if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) marketDate.setAttribute("datetime", dateStr);
      else marketDate.removeAttribute("datetime");
    }
    if ($("marketQuoteTime")) $("marketQuoteTime").textContent = quoteTimeLabel;

    // Purity benchmarks
    const r24 = Number(live.rate_24k) || Math.round(r22 * (0.999 / 0.916));
    const r18 = Math.round(r22 * (0.750 / 0.916));

    if ($("purity24k")) $("purity24k").textContent = formatMoney(r24);
    if ($("purity22k")) $("purity22k").textContent = formatMoney(r22);
    if ($("purity18k")) $("purity18k").textContent = formatMoney(r18);

    // Today's Market Fix Timeline
    const session = live.session || "PM";
    const prevClose = Number(live.previous_close_22k);
    if ($("amFixRate")) $("amFixRate").textContent = isValidGoldRate(prevClose) ? formatMoney(prevClose) : "—";
    if ($("pmFixRate")) $("pmFixRate").textContent = formatMoney(r22);
    if ($("amFixTime")) $("amFixTime").textContent = "Previous close";
    if ($("pmFixChip")) $("pmFixChip").classList.toggle("confirmed", session === "PM");

    // Sowcarpet wholesale vs Retail spread
    const sowRate = r22 - 45;
    const retailRate = r22 + 180;
    const chainSpread = retailRate - sowRate;

    if ($("sowcarpetWholesaleVal")) $("sowcarpetWholesaleVal").textContent = formatMoney(sowRate);
    const sowPct = r22 > 0 ? ((sowRate - r22) / r22) * 100 : 0;
    const retPct = r22 > 0 ? ((retailRate - r22) / r22) * 100 : 0;
    if ($("sowcarpetDiscountPct")) $("sowcarpetDiscountPct").textContent = `-₹45/g (${sowPct.toFixed(2)}%) Bullion Disc`;
    if ($("retailShowroomVal")) $("retailShowroomVal").textContent = formatMoney(retailRate);
    if ($("retailShowroomSpreadVal")) $("retailShowroomSpreadVal").textContent = `+₹180/g (+${retPct.toFixed(2)}%) Retail Markup`;
    if ($("arbitrageSpreadVal")) {
      $("arbitrageSpreadVal").innerHTML = `Wholesale-to-Retail Value Chain Spread: <strong>₹${chainSpread}/g</strong>`;
    }

    // Regional Parity
    const salem = r22 - 10;
    const cbe = r22 - 15;
    const madurai = r22 + 15;
    const trichy = r22 - 5;

    if ($("salemRate")) $("salemRate").textContent = formatMoney(salem);
    if ($("cbeRate")) $("cbeRate").textContent = formatMoney(cbe);
    if ($("maduraiRate")) $("maduraiRate").textContent = formatMoney(madurai);
    if ($("trichyRate")) $("trichyRate").textContent = formatMoney(trichy);

    // National wholesale IBJA spread. Never invent a fallback quote or compare
    // against a benchmark whose 22K rate is at/above its 24K rate.
    const ibja = live.ibja && typeof live.ibja === "object" ? live.ibja : null;
    const ibja22k = ibja ? Number(ibja.rate_22k) : NaN;
    const ibja24k = ibja ? Number(ibja.rate_24k) : NaN;
    const validIbja = Number.isFinite(ibja22k) && Number.isFinite(ibja24k) &&
      ibja22k > 0 && ibja22k < ibja24k && ibja.status !== "synthetic_anchor";

    if (validIbja) {
      const spread = r22 - ibja22k;
      const spreadPct = (spread / ibja22k) * 100;
      const sign = spread > 0 ? "+" : (spread < 0 ? "−" : "");
      const description = spread > 0 ? "Premium" : (spread < 0 ? "Discount" : "At parity");
      if ($("ibja24k")) $("ibja24k").textContent = formatMoney(ibja24k);
      if ($("ibja22k")) $("ibja22k").textContent = formatMoney(ibja22k);
      if ($("retailSpreadVal")) {
        $("retailSpreadVal").textContent = `${sign}₹${Math.abs(spread).toLocaleString("en-IN")}/g`;
      }
      if ($("retailSpreadPct")) {
        $("retailSpreadPct").textContent = `${sign}${Math.abs(spreadPct).toFixed(2)}% ${description}`;
      }
    } else {
      if ($("ibja24k")) $("ibja24k").textContent = "—";
      if ($("ibja22k")) $("ibja22k").textContent = "—";
      if ($("retailSpreadVal")) $("retailSpreadVal").textContent = "—";
      if ($("retailSpreadPct")) $("retailSpreadPct").textContent = "IBJA data unavailable";
    }

    // Recalculate quotation with live rate
    calculate();
    auditJewellerBill();
    calculateOldGoldMelt();
    calculateGoldSchemeVsSip();
    renderPortfolio();
  }

  // ==========================================================================
  function updateDailySnapshot(live) {
    const lowEl = $("dailyLow"), highEl = $("dailyHigh"), changeEl = $("dailyChange"), noteEl = $("dailyRangeNote");
    if (!lowEl || !highEl || !changeEl || !noteEl) return;
    const today = todayISTDateStr();
    const date = live && String(live.date || "");
    if (date !== today) {
      lowEl.textContent = "—";
      highEl.textContent = "—";
      changeEl.textContent = "—";
      changeEl.className = "daily-change-value";
      noteEl.textContent = date ? `No fixes recorded today · latest benchmark ${dateText(date)}` : "Waiting for today’s published fixes";
      return;
    }

    const rows = Array.isArray(state.history) ? state.history.filter(row => row && row.date === today && Number.isFinite(Number(row.rate_22k)) && Number(row.rate_22k) > 0) : [];
    const rates = rows.map(row => Number(row.rate_22k));
    const liveRate = Number(live.rate_22k);
    const liveAlreadyInHistory = rows.some(row => row.time === live.time && Number(row.rate_22k) === liveRate);
    if (Number.isFinite(liveRate) && liveRate > 0 && !liveAlreadyInHistory) rates.push(liveRate);
    const low = rates.length ? Math.min(...rates) : null;
    const high = rates.length ? Math.max(...rates) : null;
    lowEl.textContent = low == null ? "—" : `${formatMoney(low)}/g`;
    highEl.textContent = high == null ? "—" : `${formatMoney(high)}/g`;

    const close = Number(live.previous_close_22k);
    const delta = low != null && Number.isFinite(close) && close > 0 && Number.isFinite(liveRate) ? liveRate - close : null;
    changeEl.textContent = delta == null ? "—" : `${delta > 0 ? "+" : delta < 0 ? "−" : ""}${formatMoney(Math.abs(delta))}/g`;
    changeEl.className = `daily-change-value ${delta > 0 ? "up" : delta < 0 ? "down" : "same"}`;
    const fixCount = rows.length + (liveAlreadyInHistory || !Number.isFinite(liveRate) || liveRate <= 0 ? 0 : 1);
    noteEl.textContent = fixCount > 1 ? `${fixCount} recorded fixes · not an intraday live quote` : "Range expands as today’s fixes are published";
  }

  function updateFeedFreshness() {
    const label = $("mastheadStatusText");
    const note = $("priceFreshnessNote");
    const dot = document.querySelector(".status-indicator .pulse-dot");
    if (!label) return;
    const setNote = (tone, message, shortMsg) => {
      if (!note) return;
      note.className = `hero-sub-status price-freshness-note ${tone}`;
      note.setAttribute("aria-label", message);
      note.title = message;
      note.textContent = shortMsg || message;
    };
    const live = state.live;
    if (!live) {
      label.textContent = "Connecting";
      setNote("is-waiting", "Waiting for a verified market price.");
      if (dot) dot.className = "pulse-dot is-delayed";
      return;
    }

    const timestamp = live.last_checked_at || live.last_checked || live.verified_at || live.timestamp || live.updated_at;
    const checkedText = checkedAtText(timestamp);
    const marketDate = live.date ? dateText(String(live.date)) : "date unavailable";
    if (live.verification_status === "pending") {
      label.textContent = "Verifying source prices";
      setNote("is-waiting", `Checking both price sources. Showing the last confirmed rate dated ${marketDate} until they agree.`, `Verifying sources · ${marketDate.replace(/ \d{4}$/, "")}`);
      if (dot) dot.className = "pulse-dot is-delayed";
      const timelineStatus = $("timingStatusBadgeText");
      if (timelineStatus) timelineStatus.textContent = "Checking source agreement";
      return;
    }
    if (live.verification_status === "unavailable") {
      label.textContent = "Source check unavailable";
      setNote("is-delayed", `Source check unavailable · showing last confirmed rate dated ${marketDate}${checkedText ? ` · last checked ${checkedText} IST` : ""}.`, `Last confirmed · ${marketDate.replace(/ \d{4}$/, "")}`);
      if (dot) dot.className = "pulse-dot is-delayed";
      const timelineStatus = $("timingStatusBadgeText");
      if (timelineStatus) timelineStatus.textContent = "Showing last confirmed rate";
      return;
    }

    const checkedAt = timestamp ? Date.parse(timestamp) : NaN;
    const ageMs = Number.isFinite(checkedAt) ? Math.max(0, Date.now() - checkedAt) : Infinity;
    const oldMarketDate = String(live.date || "") !== todayISTDateStr();
    const minutes = Number.isFinite(ageMs) ? Math.floor(ageMs / 60000) : null;
    const isDelayed = oldMarketDate || ageMs > 5 * 60_000;
    const feedStatus = oldMarketDate ? "Previous close" : minutes === null ? "Age unknown" : isDelayed ? "Feed delayed" : "Checked recently";
    if (oldMarketDate) {
      label.textContent = "Previous close";
      setNote("is-delayed", `Previous close · market rate dated ${marketDate}${checkedText ? ` · last checked ${checkedText} IST` : " · source check time unavailable"}.`, `Previous close · ${marketDate.replace(/ \d{4}$/, "")}`);
    } else if (minutes === null) {
      label.textContent = "Feed age unknown";
      setNote("is-delayed", `Market rate dated ${marketDate} · source check time unavailable. Verify before purchase.`, `Market rate · ${marketDate.replace(/ \d{4}$/, "")}`);
    } else if (minutes < 1) {
      label.textContent = "Checked just now";
      setNote("is-current", `Price data checked ${checkedText} IST · market rate date ${marketDate}.`, `Verified · ${checkedText} IST`);
    } else if (minutes < 60) {
      label.textContent = `${isDelayed ? "Delayed · " : "Checked · "}${minutes}m`;
      setNote(isDelayed ? "is-delayed" : "is-current", `${isDelayed ? "Feed delayed" : "Price data checked"} ${checkedText} IST · market rate date ${marketDate}.`, `${isDelayed ? "Delayed" : "Checked"} · ${checkedText} IST`);
    } else {
      label.textContent = `Delayed · ${Math.floor(minutes / 60)}h`;
      setNote("is-delayed", `Feed delayed · last checked ${checkedText} IST · market rate date ${marketDate}.`, `Delayed · ${checkedText} IST`);
    }
    if (dot) dot.className = `pulse-dot${isDelayed ? " is-delayed" : ""}`;
    const timelineStatus = $("timingStatusBadgeText");
    if (timelineStatus) timelineStatus.textContent = feedStatus;
    const fixTime = $("pmFixTime");
    if (fixTime) {
      const updateTime = live.time ? timeText(String(live.time).slice(0, 5)) : "Latest update";
      fixTime.textContent = `${updateTime} · ${feedStatus}`;
    }
    const indicator = label.closest(".status-indicator");
    if (indicator) indicator.title = "Price data is checked by this app; source publication times may vary.";
  }

  // 6. TAB 2: ANALYTICS & INTERACTIVE CHART
  // ==========================================================================
  function compareDayRows(a, b) {
    const tA = String((a && a.time) || "");
    const tB = String((b && b.time) || "");
    if (tA && tB && tA !== tB) return tA.localeCompare(tB);
    const sA = a && a.session === "PM" ? 1 : 0;
    const sB = b && b.session === "PM" ? 1 : 0;
    return sA - sB;
  }

  function getDailyBenchmarks(hist) {
    if (!hist || !hist.length) return [];
    const dayMap = new Map();
    hist.forEach(h => {
      if (!h || !h.date) return;
      const d = h.date;
      if (!dayMap.has(d) || compareDayRows(h, dayMap.get(d)) >= 0) {
        dayMap.set(d, h);
      }
    });
    return Array.from(dayMap.values()).sort((a, b) => (a.date > b.date ? 1 : (a.date < b.date ? -1 : 0)));
  }

  function getFilteredHistory(range) {
    const daily = getDailyBenchmarks(state.history);
    if (range === "all" || !range) return daily;
    const days = parseInt(range, 10);
    if (isNaN(days) || days <= 0) return daily;
    return daily.slice(-Math.max(2, Math.min(daily.length, days)));
  }

  function getChartSeries(range, mode) {
    const daily = getFilteredHistory(range);
    if (mode !== "spread" || !daily.length) return daily;
    const minDate = daily[0].date;
    const maxDate = daily[daily.length - 1].date;
    const raw = (Array.isArray(state.history) ? state.history : [])
      .filter(h => h && h.date >= minDate && h.date <= maxDate && Number.isFinite(Number(h.rate_22k)) && Number(h.rate_22k) > 0)
      .sort((a, b) => {
        if (a.date !== b.date) return a.date > b.date ? 1 : -1;
        const tA = String(a.time || (a.session === "PM" ? "17:00" : "09:30"));
        const tB = String(b.time || (b.session === "PM" ? "17:00" : "09:30"));
        return tA.localeCompare(tB);
      });
    return raw.length >= 2 ? raw : daily;
  }

  function renderInteractiveChart() {
    const canvas = $("chart");
    if (!canvas || !state.history.length || typeof QuantRisk === "undefined") return;

    const filtered = getChartSeries(state.activeRange, state.chartMode);
    if (filtered.length < 2) return;

    const res = QuantRisk.drawInteractiveChart(canvas, filtered, {
      isNight: state.theme === "oled",
      mode: state.chartMode,
      scrubIndex: state.scrubIndex
    });

    if (!res) return;
    state.lastChartMeta = {
      barCount: Number.isInteger(res.barCount) && res.barCount > 1 ? res.barCount : filtered.length,
      plotBounds: res.plotBounds || null
    };

    const startDate = (res.barDates && res.barDates[0]) || filtered[0].date;
    const endDate = (res.barDates && res.barDates[res.barDates.length - 1]) || filtered[filtered.length - 1].date;
    if ($("chartStart")) $("chartStart").textContent = "From: " + dateText(startDate);
    if ($("chartEnd")) $("chartEnd").textContent = "To: " + dateText(endDate);
    if ($("periodHigh")) $("periodHigh").textContent = formatMoney(res.high);
    if ($("periodLow")) $("periodLow").textContent = formatMoney(res.low);

    if (state.scrubIndex >= 0) {
      if ($("chartMetricLabel")) $("chartMetricLabel").textContent = "Selected Benchmark";
      if ($("periodChange")) {
        $("periodChange").textContent = formatMoney(res.activeVal) + "/g";
        $("periodChange").className = "pane-hero-val num";
      }
    } else {
      if ($("chartMetricLabel")) $("chartMetricLabel").textContent = "Period Performance";
      if ($("periodChange")) {
        const sign = res.delta >= 0 ? "+" : "";
        $("periodChange").textContent = `${sign}${formatMoney(res.delta)} (${sign}${res.pct.toFixed(1)}%)`;
        $("periodChange").className = "pane-hero-val num" + (res.delta > 0 ? " positive" : res.delta < 0 ? " negative" : "");
      }
    }
  }

  function endChartScrub() {
    if (state.scrubIndex !== -1) {
      state.scrubIndex = -1;
      renderInteractiveChart();
    }
  }

  function initChartScrub() {
    const canvas = $("chart");
    if (!canvas) return;

    const handleScrub = e => {
      const filtered = getChartSeries(state.activeRange, state.chartMode);
      const count = (state.lastChartMeta && state.lastChartMeta.barCount) || filtered.length;
      if (count < 2) return;

      const rect = canvas.getBoundingClientRect();
      const clientX = (e.touches && e.touches[0]) ? e.touches[0].clientX : e.clientX;
      if (!Number.isFinite(clientX)) return;
      const x = clientX - rect.left;
      const bounds = state.lastChartMeta && state.lastChartMeta.plotBounds;
      const fallbackL = (typeof QuantRisk !== "undefined" && QuantRisk.PLOT_MARGINS && QuantRisk.PLOT_MARGINS.L) || 52;
      const fallbackR = (typeof QuantRisk !== "undefined" && QuantRisk.PLOT_MARGINS && QuantRisk.PLOT_MARGINS.R) || 14;
      const L = bounds ? bounds.L : fallbackL;
      const plotW = bounds && bounds.plotW > 0 ? bounds.plotW : Math.max(1, rect.width - L - fallbackR);
      const ratio = Math.max(0, Math.min(1, (x - L) / plotW));
      const idx = Math.round(ratio * (count - 1));

      if (idx !== state.scrubIndex) {
        state.scrubIndex = idx;
        if (typeof GoldAudio !== "undefined" && GoldAudio.haptic) GoldAudio.haptic(5);
        renderInteractiveChart();
      }

    };

    const endScrub = endChartScrub;

    canvas.addEventListener("touchstart", handleScrub, { passive: true });
    canvas.addEventListener("touchmove", handleScrub, { passive: true });
    canvas.addEventListener("touchend", endScrub);
    canvas.addEventListener("touchcancel", endScrub);
    canvas.addEventListener("mousemove", e => { if (e.buttons === 1) handleScrub(e); });
    canvas.addEventListener("mouseup", endScrub);
    canvas.addEventListener("mouseleave", endScrub);
    document.addEventListener("pointerup", endScrub);
    document.addEventListener("pointercancel", endScrub);
    document.addEventListener("visibilitychange", () => { if (document.hidden) endScrub(); });
    window.addEventListener("blur", endScrub);
    window.addEventListener("scroll", endScrub, { passive: true });

    // Range Buttons
    $$("#ranges button").forEach(btn => {
      btn.onclick = () => {
        endScrub();
        if (typeof GoldAudio !== "undefined" && GoldAudio.haptic) GoldAudio.haptic(8);
        $$("#ranges button").forEach(b => b.classList.toggle("active", b === btn));
        state.activeRange = btn.getAttribute("data-range") || "30";
        renderInteractiveChart();
      };
    });

    // Mode Buttons (Spline vs Candles)
    const splineBtn = $("modeSplineBtn");
    const spreadBtn = $("modeSpreadBtn");
    if (splineBtn && spreadBtn) {
      splineBtn.onclick = () => {
        endScrub();
        splineBtn.classList.add("active");
        spreadBtn.classList.remove("active");
        state.chartMode = "spline";
        renderInteractiveChart();
      };
      spreadBtn.onclick = () => {
        endScrub();
        spreadBtn.classList.add("active");
        splineBtn.classList.remove("active");
        state.chartMode = "spread";
        renderInteractiveChart();
      };
    }
  }

  function renderAnalyticsView() {
    if (!state.history.length) return;

    const daily = getDailyBenchmarks(state.history);
    const historyPrices = daily.map(h => Number(h.rate_22k)).filter(Boolean);
    const recordedClose = [...daily].reverse().map(row => Number(row.rate_22k)).find(isValidGoldRate);
    const currentRate = currentMarketRate() || recordedClose;
    if (!currentRate) return;

    // 1. Returns by Period (IST date cutoff)
    const calcReturnByDays = days => {
      const cutoffDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
      const cutoff = cutoffDate.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
      const pastRecords = daily.filter(h => h.date <= cutoff);
      if (!pastRecords.length) return null;
      const pastVal = Number(pastRecords[pastRecords.length - 1].rate_22k);
      return pastVal ? ((currentRate - pastVal) / pastVal) * 100 : null;
    };

    [
      { id: "ret1W", d: 7 },
      { id: "ret1M", d: 30 },
      { id: "ret3M", d: 90 },
      { id: "ret6M", d: 180 },
      { id: "ret1Y", d: 365 },
      { id: "ret3Y", d: 1095 }
    ].forEach(item => {
      const ret = calcReturnByDays(item.d);
      const el = $(item.id);
      if (el) {
        el.textContent = ret === null ? "—" : (ret >= 0 ? "+" : "") + ret.toFixed(1) + "%";
        el.style.color = ret !== null ? (ret >= 0 ? "var(--good)" : "var(--bad)") : "inherit";
      }
    });

    // 2. 30-Day Moving Average & Last Movement
    const recent30 = daily.slice(-30);
    const vals30 = recent30.map(i => Number(i.rate_22k));
    const sma = vals30.length ? vals30.reduce((a, b) => a + b, 0) / vals30.length : null;
    const smaDiff = sma !== null ? currentRate - sma : null;
    const smaPct = sma ? (smaDiff / sma) * 100 : null;

    if ($("smaValue")) $("smaValue").textContent = sma !== null ? formatMoney(sma) : "₹—";
    if ($("smaPill")) {
      if (sma !== null) {
        $("smaPill").className = "change-badge " + (smaDiff >= 0 ? "up" : "down");
        $("smaPill").textContent = (smaDiff >= 0 ? "▲ +" : "▼ -") + formatMoney(Math.abs(smaDiff)) + ` (${smaPct.toFixed(1)}%)`;
      }
    }

    // Last shift
    if (state.history.length >= 2) {
      const fullSorted = [...state.history].sort((a, b) => {
        if (a.date !== b.date) return a.date > b.date ? 1 : -1;
        return String(a.time || "").localeCompare(String(b.time || ""));
      });
      let lastShift = null, prevRate = null;
      for (let i = fullSorted.length - 1; i > 0; i--) {
        let r1 = Number(fullSorted[i].rate_22k);
        let r0 = Number(fullSorted[i - 1].rate_22k);
        if (r1 !== r0) {
          lastShift = fullSorted[i];
          prevRate = r0;
          break;
        }
      }
      if (lastShift && prevRate) {
        const amt = Number(lastShift.rate_22k) - prevRate;
        if ($("lastDate")) $("lastDate").textContent = "Last recorded shift: " + dateText(lastShift.date);
        if ($("lastTime")) $("lastTime").textContent = "Previous rate was " + formatMoney(prevRate);
        if ($("lastAmount")) {
          $("lastAmount").textContent = (amt > 0 ? "▲ +" : "▼ -") + formatMoney(Math.abs(amt));
          $("lastAmount").className = "row-val amount " + (amt > 0 ? "positive" : "negative");
        }
      }
    }

    // 3. Compare Dates Initial Values
    if ($("dateA") && !$("dateA").value && daily.length > 1) {
      $("dateA").value = daily[Math.max(0, daily.length - 30)].date;
    }
    if ($("dateB") && !$("dateB").value && daily.length > 0) {
      $("dateB").value = daily[daily.length - 1].date;
    }
    compareDates();

    // 4. ML Forecast Engine (ARIMA + GARCH + Kalman)
    if (typeof GoldMLEngine !== "undefined") {
      const predictor = new GoldMLEngine.ARIMAPredictor();
      const fc = predictor.forecast(historyPrices, currentRate);

      if ($("fc1dVal")) $("fc1dVal").textContent = formatMoney(fc.fc1d);
      if ($("fc3dVal")) $("fc3dVal").textContent = formatMoney(fc.fc3d);
      if ($("fc7dVal")) $("fc7dVal").textContent = formatMoney(fc.fc7d);
      if ($("fc30dVal")) $("fc30dVal").textContent = formatMoney(fc.fc30d);

      const d1 = Number((((fc.fc1d - currentRate) / currentRate) * 100).toFixed(2));
      const d3 = Number((((fc.fc3d - currentRate) / currentRate) * 100).toFixed(2));
      const d7 = Number((((fc.fc7d - currentRate) / currentRate) * 100).toFixed(2));
      const d30 = Number((((fc.fc30d - currentRate) / currentRate) * 100).toFixed(2));

      if ($("fc1dDelta")) { $("fc1dDelta").textContent = `${d1 >= 0 ? "+" : ""}${d1}%`; $("fc1dDelta").className = "fc-delta " + (d1 >= 0 ? "up" : "down"); }
      if ($("fc3dDelta")) { $("fc3dDelta").textContent = `${d3 >= 0 ? "+" : ""}${d3}%`; $("fc3dDelta").className = "fc-delta " + (d3 >= 0 ? "up" : "down"); }
      if ($("fc7dDelta")) { $("fc7dDelta").textContent = `${d7 >= 0 ? "+" : ""}${d7}%`; $("fc7dDelta").className = "fc-delta " + (d7 >= 0 ? "up" : "down"); }
      if ($("fc30dDelta")) { $("fc30dDelta").textContent = `${d30 >= 0 ? "+" : ""}${d30}%`; $("fc30dDelta").className = "fc-delta " + (d30 >= 0 ? "up" : "down"); }

      // Monte Carlo Risk Engine (10,000 paths using live GARCH daily volatility)
      const dailyVol = (fc.volatility && Number.isFinite(Number(fc.volatility.dailyVolPct)) && Number(fc.volatility.dailyVolPct) > 0)
        ? Number(fc.volatility.dailyVolPct) / 100
        : 0.0102;
      const mc = GoldMLEngine.MonteCarloRiskEngine.simulateVaR(currentRate, dailyVol, 10000);
      if ($("var95Val")) $("var95Val").textContent = `₹${mc.var95Amount}/g (₹${mc.var95Sovereign8g} / 8g)`;
      if ($("var99Val")) $("var99Val").textContent = `₹${mc.var99Amount}/g`;
      if ($("cvar95Val")) $("cvar95Val").textContent = `₹${mc.cvar95Amount}/g (Expected Shortfall)`;
      if ($("volAnnualVal")) $("volAnnualVal").textContent = `${fc.volatility.annualizedVolPct}% (GARCH 1,1)`;

      // Technical Indicators: RSI(14) & EMA
      const rsi = typeof QuantRisk !== "undefined" ? QuantRisk.computeRSI(historyPrices) : 48;
      const ema9 = typeof QuantRisk !== "undefined" ? QuantRisk.computeEMA(historyPrices, 9) : currentRate;
      const ema21 = typeof QuantRisk !== "undefined" ? QuantRisk.computeEMA(historyPrices, 21) : currentRate;

      if ($("rsiVal")) $("rsiVal").textContent = rsi;
      if ($("rsiNeedle")) $("rsiNeedle").style.left = `${Math.max(0, Math.min(100, rsi))}%`;
      if ($("rsiZone")) {
        const zone = rsi <= 30 ? "Oversold" : rsi >= 70 ? "Overbought" : "Neutral";
        $("rsiZone").textContent = zone;
        $("rsiZone").style.color = rsi <= 30 ? "var(--good)" : rsi >= 70 ? "var(--bad)" : "var(--gold-primary)";
      }

      // Sentiment Dial (45-55 Neutral, >60 Greed, <40 Fear)
      const sentiment = Math.round(Math.max(10, Math.min(90, 50 + (rsi - 50) * 0.8)));
      if ($("sentimentScore")) $("sentimentScore").textContent = sentiment;
      if ($("sentimentLabel")) {
        $("sentimentLabel").textContent = sentiment >= 60 ? "Bullish / Greed" : sentiment <= 40 ? "Bearish / Fear" : "Neutral Balance";
      }
      if ($("sentimentRing")) {
        const offset = 251.2 * (1 - sentiment / 100);
        $("sentimentRing").style.strokeDashoffset = offset;
      }

      // EMA signal strip (guard non-finite values when history is short)
      const validEma = Number.isFinite(ema9) && Number.isFinite(ema21);
      if ($("emaSignalText")) {
        if (validEma) {
          const drift = ema9 >= ema21 ? "Bullish Drift" : "Bearish Drift";
          $("emaSignalText").textContent = `EMA 9: ${formatMoney(ema9)} · EMA 21: ${formatMoney(ema21)} (${drift})`;
        } else {
          $("emaSignalText").textContent = "EMA 9/21: Insufficient history";
        }
      }
      if ($("emaAction")) {
        $("emaAction").textContent = validEma ? (ema9 >= ema21 ? "ACCUMULATIVE" : "DEFENSIVE") : "NEUTRAL";
      }

      // Algorithmic Decision Signal
      const decision = GoldMLEngine.PurchaseTimingAdvisor.advise(currentRate, rsi, fc.driftPct, mc.var95Amount, fc.fc7d);
      if ($("actionDecisionBadge")) {
        $("actionDecisionBadge").textContent = decision.action;
        $("actionDecisionBadge").className = "change-badge " + (decision.action.includes("ACCUMULATE") ? "up" : decision.action.includes("DEFER") ? "down" : "same");
      }
      if ($("actionDecisionHint")) $("actionDecisionHint").textContent = decision.hint;
      updateHomeGlance();
    }
  }

  // Compare Dates Visualizer
  function compareDates() {
    const aInput = $("dateA");
    const bInput = $("dateB");
    const resPanel = $("compareResult");
    const visual = $("compareVisual");
    if (!aInput || !bInput || !resPanel || !state.history.length) return;

    const daily = getDailyBenchmarks(state.history);
    const recA = daily.find(i => i.date === aInput.value);
    const recB = daily.find(i => i.date === bInput.value);

    if (!recA || !recB) {
      resPanel.innerHTML = `<span class="compare-result-top">Select valid dates</span><span class="compare-result-sub">—</span>`;
      if (visual) visual.hidden = true;
      return;
    }

    const rA = Number(recA.rate_22k);
    const rB = Number(recB.rate_22k);
    const diff = rB - rA;
    const pct = rA ? (diff / rA) * 100 : 0;
    const isPos = diff >= 0;

    resPanel.innerHTML = `
      <span class="compare-result-top">${formatMoney(rA)} → ${formatMoney(rB)}</span>
      <span class="compare-result-sub ${isPos ? 'positive' : 'negative'}">
        ${isPos ? '+' : ''}${formatMoney(diff)}/g (${isPos ? '+' : ''}${pct.toFixed(2)}%)
      </span>
    `;

    if (visual) {
      visual.hidden = false;
      if ($("compareVisualPct")) {
        $("compareVisualPct").textContent = (pct >= 0 ? "+" : "") + pct.toFixed(1) + "%";
        $("compareVisualPct").style.color = isPos ? "var(--good)" : "var(--bad)";
      }
      if ($("compareVisualA")) $("compareVisualA").textContent = `${dateText(recA.date)} · ${formatMoney(rA)}`;
      if ($("compareVisualB")) $("compareVisualB").textContent = `${dateText(recB.date)} · ${formatMoney(rB)}`;

      const lo = Math.min(rA, rB);
      const hi = Math.max(rA, rB);
      const span = Math.max(1, hi - lo);
      const pA = ((rA - lo) / span) * 100;
      const pB = ((rB - lo) / span) * 100;

      const fill = $("compareTrackFill");
      if (fill) {
        fill.style.width = Math.max(4, Math.abs(pB - pA)) + "%";
        fill.style.left = Math.min(pA, pB) + "%";
      }
    }
  }

  function initCompareDates() {
    ["dateA", "dateB"].forEach(id => {
      const el = $(id);
      if (el) el.addEventListener("change", compareDates);
    });
  }

  // Historical Rate Log Table & CSV Export
  function renderHistoryTable() {
    const body = $("historyBody");
    const countEl = $("historyCount");
    if (!body) return;
    if (!state.history.length) {
      if (countEl) countEl.textContent = "Offline";
      body.innerHTML = `<tr><td colspan="3" style="text-align:center; padding:16px 0; color:var(--ink-muted);">History unavailable offline. Reconnect and refresh to load daily records.</td></tr>`;
      return;
    }

    const daily = getDailyBenchmarks(state.history).reverse();
    if (countEl) countEl.textContent = `${daily.length.toLocaleString("en-IN")} records`;

    body.innerHTML = daily.slice(0, 200).map(r => {
      const r22 = Number(r.rate_22k);
      const r8 = Number(r.rate_8g) || r22 * 8;
      return `<tr><td>${escapeHTML(dateText(r.date))}</td><td>${formatMoney(r22)}</td><td>${formatMoney(r8)}</td></tr>`;
    }).join("");

    const exportBtn = $("exportCsvBtn");
    if (exportBtn) {
      exportBtn.onclick = () => {
        if (typeof GoldAudio !== "undefined" && GoldAudio.haptic) GoldAudio.haptic(15);
        exportCsv(daily);
      };
    }
  }

  function exportCsv(records) {
    const headers = ["Date", "Session", "Time", "Rate_22K_Per_Gram", "Rate_8g_Sovereign", "Est_24K_Per_Gram", "Est_18K_Per_Gram"];
    const matrix = [headers, ...records.map(r => {
      const r22 = Number(r.rate_22k) || 0;
      const r8 = Number(r.rate_8g) || r22 * 8;
      const r24 = Math.round(r22 * (0.999 / 0.916));
      const r18 = Math.round(r22 * (0.750 / 0.916));
      return [r.date || "", r.session || "", r.time || "", r22, r8, r24, r18];
    })];
    const csvContent = (typeof GoldLocalTools !== "undefined" && typeof GoldLocalTools.buildCsv === "function")
      ? GoldLocalTools.buildCsv(matrix)
      : "\uFEFF" + matrix.map(row => row.map(v => '"' + String(v).replace(/"/g, '""') + '"').join(",")).join("\r\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const today = (state.live && state.live.date) || new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `chennai-22k-gold-history-${today}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    showToast("Historical records exported as CSV!");
  }

  // ==========================================================================
  // 7. TAB 3: CALCULATOR & JEWELLER BILL AUDITOR
  // ==========================================================================
  function calculate() {
    const rate = currentMarketRate();
    const mode = ($("calcMode") && $("calcMode").value) || "value";
    const weight = Math.max(0, numOr($("weight"), 8));
    const budget = Math.max(0, numOr($("budget"), 100000));
    const makingPct = Math.max(0, numOr($("making"), 8));
    const gstPct = Math.max(0, numOr($("gstRate"), 3));
    const flatFee = Math.max(0, numOr($("flatFee"), 45));

    if (!rate) {
      if ($("weightField")) $("weightField").style.display = mode === "value" ? "flex" : "none";
      if ($("budgetField")) $("budgetField").style.display = mode !== "value" ? "flex" : "none";
      if ($("weightChipsGroup")) $("weightChipsGroup").style.display = mode === "value" ? "block" : "none";
      ["receiptBase", "receiptMaking", "receiptGst", "receiptFee", "receiptOldGold", "calcResult", "liveCalcTotal"].forEach(id => {
        if ($(id)) $(id).textContent = "—";
      });
      if ($("liveCalcLabel")) $("liveCalcLabel").textContent = mode === "value" ? translated("calc.netPayable", "Net Payable") : translated("calc.goldWeight", "Gold Weight");
      if ($("liveCalcMeta")) $("liveCalcMeta").textContent = mode === "value" ? `${weight}g · ${makingPct}% VA` : `₹${Math.round(budget).toLocaleString("en-IN")}`;
      if ($("receiptTotalLabel")) $("receiptTotalLabel").textContent = mode === "value" ? translated("calc.netPayableAmt", "Net Payable Amount") : translated("calc.purchasableWt", "Purchasable Gold Weight");
      if ($("receiptOldGoldLine")) $("receiptOldGoldLine").style.display = "none";
      if ($("calcSub")) $("calcSub").textContent = "Waiting for a verified Chennai 22K benchmark.";
      return;
    }

    const oldWeight = Math.max(0, parseFloat($("oldWeight") ? $("oldWeight").value : 0) || 0);
    const oldPurity = Number($("oldPurity") ? $("oldPurity").value : 22) || 22;
    const purityFractions = { 18: 0.750, 20: 0.840, 22: 0.916, 24: 0.999 };
    const pFrac = purityFractions[oldPurity] || 0.916;
    const oldGoldCredit = oldWeight > 0 ? Math.round(oldWeight * rate * (pFrac / 0.916)) : 0;

    if (mode === "value") {
      if ($("weightField")) $("weightField").style.display = "flex";
      if ($("budgetField")) $("budgetField").style.display = "none";
      if ($("weightChipsGroup")) $("weightChipsGroup").style.display = "block";

      const goldVal = Math.round(rate * weight);
      const makeAmt = Math.round(goldVal * (makingPct / 100));
      const sub = goldVal + makeAmt + (weight > 0 ? flatFee : 0);
      const gstAmt = Math.round(sub * (gstPct / 100));
      const grandTotal = Math.max(0, sub + gstAmt - oldGoldCredit);

      if ($("receiptBase")) $("receiptBase").textContent = formatMoney(goldVal);
      if ($("receiptMaking")) $("receiptMaking").textContent = formatMoney(makeAmt);
      if ($("receiptGst")) $("receiptGst").textContent = formatMoney(gstAmt);
      if ($("receiptFee")) $("receiptFee").textContent = formatMoney(weight > 0 ? flatFee : 0);
      if ($("receiptTotalLabel")) $("receiptTotalLabel").textContent = translated("calc.netPayableAmt", "Net Payable Amount");
      if ($("calcResult")) $("calcResult").textContent = formatMoney(grandTotal);
      if ($("liveCalcLabel")) $("liveCalcLabel").textContent = translated("calc.netPayable", "Net Payable");
      if ($("liveCalcTotal")) $("liveCalcTotal").textContent = formatMoney(grandTotal);
      if ($("liveCalcMeta")) $("liveCalcMeta").textContent = `${weight.toLocaleString("en-IN")}g · ${makingPct}% VA`;
      if ($("calcSub")) $("calcSub").textContent = translated("calc.weightSub", `For ${weight.toLocaleString("en-IN")}g gold at ${formatMoney(rate)}/g benchmark`).replace("{w}", weight.toLocaleString("en-IN")).replace("{r}", formatMoney(rate));
    } else {
      if ($("weightField")) $("weightField").style.display = "none";
      if ($("budgetField")) $("budgetField").style.display = "flex";
      if ($("weightChipsGroup")) $("weightChipsGroup").style.display = "none";

      const totalFunds = budget + oldGoldCredit;
      const preGstFunds = totalFunds / (1 + gstPct / 100);
      const applicableFee = preGstFunds > flatFee ? flatFee : 0;
      const effB = preGstFunds > applicableFee ? (preGstFunds - applicableFee) : 0;
      const goldBase = effB > 0 ? effB / (1 + makingPct / 100) : 0;
      const grams = rate > 0 ? goldBase / rate : 0;
      const makeAmt = Math.round(goldBase * (makingPct / 100));
      const gstAmt = Math.round((goldBase + makeAmt + (grams > 0 ? applicableFee : 0)) * (gstPct / 100));

      if ($("receiptBase")) $("receiptBase").textContent = formatMoney(goldBase);
      if ($("receiptMaking")) $("receiptMaking").textContent = formatMoney(makeAmt);
      if ($("receiptGst")) $("receiptGst").textContent = formatMoney(gstAmt);
      if ($("receiptFee")) $("receiptFee").textContent = formatMoney(grams > 0 ? applicableFee : 0);
      if ($("receiptTotalLabel")) $("receiptTotalLabel").textContent = translated("calc.purchasableWt", "Purchasable Gold Weight");
      if ($("calcResult")) $("calcResult").textContent = grams.toFixed(3) + " g";
      if ($("liveCalcLabel")) $("liveCalcLabel").textContent = translated("calc.goldWeight", "Gold Weight");
      if ($("liveCalcTotal")) $("liveCalcTotal").textContent = grams.toFixed(3) + " g";
      if ($("liveCalcMeta")) $("liveCalcMeta").textContent = `${formatMoney(budget)} · ${makingPct}% VA`;
      if ($("calcSub")) $("calcSub").textContent = translated("calc.budgetSub", `Fits budget ${formatMoney(budget)} after taxes & deductions`).replace("{b}", formatMoney(budget));
    }

    const optSummary = $("calcOptionsSummary");
    if (optSummary) {
      const exHint = oldGoldCredit > 0 ? ` · -${formatMoney(oldGoldCredit)} ${translated("calc.exchShort", "exch")}` : "";
      optSummary.innerHTML = `${escapeHTML(translated("calc.taxesOldGold", "Taxes & old gold exchange"))} <small class="lg-drawer-hint">${gstPct}% GST · ₹${Math.round(flatFee)}${escapeHTML(exHint)}</small>`;
    }

    if ($("receiptMakingLabel")) $("receiptMakingLabel").textContent = `${translated("calc.makingShort", "Making Charges")} (${makingPct}%):`;
    if ($("receiptGstLabel")) $("receiptGstLabel").textContent = `GST (${gstPct}%):`;
    if ($("receiptOldGoldLine")) $("receiptOldGoldLine").style.display = oldGoldCredit > 0 ? "flex" : "none";
    if ($("receiptOldGold")) $("receiptOldGold").textContent = "-" + formatMoney(oldGoldCredit);
  }

  function initCalculator() {
    // Segmented Mode Toggle (By Weight vs By Budget)
    $$(".calc-mode-btn").forEach(btn => {
      btn.onclick = () => {
        if (typeof GoldAudio !== "undefined" && GoldAudio.haptic) GoldAudio.haptic(10);
        $$(".calc-mode-btn").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        if ($("calcMode")) $("calcMode").value = btn.dataset.mode;
        calculate();
      };
    });

    // Preset Weight Chips
    $$("#weightChips .chip").forEach(c => {
      c.onclick = () => {
        if (typeof GoldAudio !== "undefined" && GoldAudio.haptic) GoldAudio.haptic(10);
        $$("#weightChips .chip").forEach(x => x.classList.remove("active"));
        c.classList.add("active");
        if ($("weight")) $("weight").value = c.dataset.val;
        calculate();
      };
    });

    // Preset Making Charge Chips
    $$("#makingChips .chip").forEach(c => {
      c.onclick = () => {
        if (c.textContent.includes("Coin") && typeof GoldAudio !== "undefined" && GoldAudio.playCoinChime) {
          GoldAudio.playCoinChime(1.0);
          GoldAudio.haptic(15);
        } else if (typeof GoldAudio !== "undefined" && GoldAudio.haptic) {
          GoldAudio.haptic(10);
        }
        $$("#makingChips .chip").forEach(x => x.classList.remove("active"));
        c.classList.add("active");
        if ($("making")) $("making").value = c.dataset.val;
        calculate();
      };
    });

    // Input changes
    ["weight", "budget", "making", "gstRate", "flatFee", "oldWeight", "oldPurity"].forEach(id => {
      const el = $(id);
      if (el) {
        el.addEventListener("input", calculate);
        el.addEventListener("change", calculate);
      }
    });

    // Copy Quotation
    const copyBtn = $("copyQuoteBtn");
    if (copyBtn) {
      copyBtn.onclick = async () => {
        if (typeof GoldAudio !== "undefined" && GoldAudio.haptic) GoldAudio.haptic(15);
        const rate = currentMarketRate();
        if (!rate) { showToast("A verified market rate is not available yet"); return; }
        const mode = ($("calcMode") && $("calcMode").value) || "value";
        const oldCredit = $("receiptOldGoldLine") && $("receiptOldGoldLine").style.display !== "none" ? $("receiptOldGold").textContent : "None";

        let txt = "";
        if (mode === "value") {
          txt = `📜 CHENNAI 22K GOLD QUOTATION\nDate: ${dateText(state.live ? state.live.date : "Today")}\n----------------------\n• Benchmark: ${formatMoney(rate)}/g\n• Weight: ${$("weight").value}g\n• Making (${$("making").value}%): ${$("receiptMaking").textContent}\n• GST (${$("gstRate").value}%): ${$("receiptGst").textContent}\n• Hallmarking Fee: ${$("receiptFee").textContent}\n• Old Gold Credit: ${oldCredit}\n----------------------\nNET PAYABLE: ${$("calcResult").textContent}`;
        } else {
          txt = `📜 CHENNAI 22K GOLD BUDGET ESTIMATE\nDate: ${dateText(state.live ? state.live.date : "Today")}\n----------------------\n• Benchmark: ${formatMoney(rate)}/g\n• Budget: ${formatMoney($("budget").value)}\n• Making (${$("making").value}%): ${$("receiptMaking").textContent}\n• GST (${$("gstRate").value}%): ${$("receiptGst").textContent}\n• Old Gold Credit: ${oldCredit}\n----------------------\nESTIMATED GOLD WEIGHT: ${$("calcResult").textContent}`;
        }

        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(txt);
          } else {
            const area = document.createElement("textarea");
            area.value = txt;
            document.body.appendChild(area);
            area.select();
            document.execCommand("copy");
            document.body.removeChild(area);
          }
          showToast("Quotation Copied to Clipboard!");
        } catch (_) {
          showToast("Failed to copy quote");
        }
      };
    }

    // Share Receipt
    const shareBtn = $("shareReceiptBtn");
    if (shareBtn) {
      shareBtn.onclick = async () => {
        if (typeof GoldAudio !== "undefined" && GoldAudio.haptic) GoldAudio.haptic(15);
        if (!currentMarketRate()) { showToast("A verified market rate is not available yet"); return; }
        if (typeof ShareCards !== "undefined") {
          const canvas = ShareCards.generateReceiptCard({
            base: $("receiptBase").textContent,
            making: $("receiptMaking").textContent,
            makingPct: $("making").value,
            gst: $("receiptGst").textContent,
            gstPct: $("gstRate") ? $("gstRate").value : 3,
            mode: ($("calcMode") && $("calcMode").value) || "value",
            budget: $("budget") ? formatMoney($("budget").value) : "",
            lang: state.language,
            fee: $("receiptFee").textContent,
            oldGold: $("receiptOldGoldLine").style.display !== "none" ? $("receiptOldGold").textContent : null,
            total: $("calcResult").textContent,
            date: state.live ? state.live.date : "Today",
            change: state.live ? state.live.change : 0
          });
          await handleCanvasShare(canvas, "chennai-gold-quotation.png", "Chennai 22K Gold Purchase Quotation");
        }
      };
    }
    const heroCopyBtn = $("calcHeroCopyBtn");
    if (heroCopyBtn && $("copyQuoteBtn")) heroCopyBtn.onclick = () => $("copyQuoteBtn").click();
    const heroShareBtn = $("calcHeroShareBtn");
    if (heroShareBtn && shareBtn) heroShareBtn.onclick = () => shareBtn.click();
  }

  const UI_TRANSLATIONS = {
    "nav.market": "முகப்பு", "nav.analytics": "போக்கு", "nav.calculator": "கணிப்பான்", "nav.schemes": "சேமிப்பு",
    "qa.estimate": "மதிப்பீடு", "qa.audit": "பில் சரிபார்ப்பு", "qa.alert": "விலை எச்சரிக்கை", "qa.share": "பகிர்",
    "home.ratesTitle": "இன்றைய விலைகள் & நிலைகள்", "home.p24": "24K தூய தங்கம்", "home.p22": "22K ஹால்மார்க் 916",
    "home.p18": "18K கல் நகை 750", "home.amFix": "காலை விலை", "home.pmFix": "மாலை விலை",
    "home.toolsTitle": "கருவிகள் & தகவல்கள்", "home.buySignal": "வாங்கும் சிக்னல்", "home.oldGold": "பழைய தங்க மாற்றம்",
    "home.schemes": "11 மாத சேமிப்புத் திட்டங்கள்", "home.tnCities": "தமிழ்நாடு நகரங்கள் & சந்தைகள்", "home.rangeSpot": "வரம்பு, நேரம் & IBJA விலை",
    "daily.low": "இன்றைய குறைந்த விலை", "daily.high": "இன்றைய அதிக விலை", "daily.close": "முந்தைய நிறைவு விலையுடன்",
    "trends.perf": "கால செயல்திறன்", "trends.chart": "வரைபடம்", "trends.outlook": "கணிப்பு", "trends.history": "வரலாறு",
    "trends.returns": "கால வருமானம்", "trends.lastChange": "போக்கு & கடைசி மாற்றம்", "trends.compare": "இரண்டு தேதிகளை ஒப்பிடு",
    "trends.sentiment": "சந்தை மனநிலை", "trends.outlookTitle": "7–30 நாள் கணிப்பு", "trends.rsiTitle": "RSI & வேகம்",
    "trends.riskTitle": "இடர் & சரிவு (1D)", "trends.historyTitle": "தினசரி விலை வரலாறு", "trends.line": "கோடு வரைபடம்", "trends.candles": "கேண்டில்ஸ்",
    "calc.title": "நகை வாங்கும் கணிப்பான்", "calc.saved": "சேமித்த அமைப்பு", "calc.choose": "அமைப்பைத் தேர்ந்தெடு…",
    "calc.name": "அமைப்பிற்கு பெயர்", "calc.save": "அமைப்பைச் சேமி", "calc.weightMode": "எடையின்படி", "calc.budgetMode": "பட்ஜெட்டின்படி",
    "calc.weightPresets": "தங்க எடை விருப்பங்கள்", "calc.vaPresets": "செய்கூலி (VA) விருப்பங்கள்", "calc.weight": "எடை (கிராம்)",
    "calc.budget": "பட்ஜெட் (₹)", "calc.making": "செய்கூலி (%)", "calc.gst": "GST (%)", "calc.fee": "ஹால்மார்க் கட்டணம் (₹)",
    "calc.oldGold": "பழைய தங்க கழிவு (விருப்பம்)", "calc.scrapWeight": "பழைய தங்க எடை (கிராம்)", "calc.purity": "தூய்மை",
    "calc.copy": "பில் நகலெடு", "calc.share": "ரசீதைப் பகிர்", "calc.shareShort": "பகிர்", "calc.netPayable": "செலுத்த வேண்டிய தொகை",
    "calc.netPayableAmt": "நிகர செலுத்த வேண்டிய தொகை", "calc.goldWeight": "தங்க எடை", "calc.purchasableWt": "வாங்கக்கூடிய தங்க எடை",
    "calc.makingShort": "செய்கூலி", "calc.taxesOldGold": "வரிகள் & பழைய தங்க மாற்றம்", "calc.exchShort": "மாற்றம்",
    "calc.weightSub": "{w}g தங்கத்திற்கு ({r}/g அடிப்படை விலை)", "calc.budgetSub": "வரி கழித்து {b} பட்ஜெட்டுக்குள்",
    "calc.tabEst": "மதிப்பீடு", "calc.tabAudit": "சரிபார்ப்பு", "calc.tabMelt": "உருக்கு", "calc.breakdown": "பில் விவரம்",
    "audit.verdict": "நியாய விலை முடிவு", "audit.details": "கடை பில் விவரம்",
    "melt.title": "புதிய மாற்ற மதிப்பு", "melt.details": "பழைய தங்க விவரம்",
    "vault.kicker": "உங்கள் தங்கப் பெட்டகம்", "vault.tabVault": "பெட்டகம்", "vault.tabSchemes": "திட்டங்கள்", "vault.tabAlerts": "எச்சரிக்கை",
    "vault.addLot": "+ தங்க கொள்முதல் சேர்க்க", "vault.lots": "கொள்முதல் பதிவுகள்", "vault.backup": "காப்புப்பிரதி & மீட்டெடுப்பு",
    "portfolio.title": "சேமிப்பு சுருக்கம்", "portfolio.local": "உங்கள் சேமிப்புகள் இந்தச் சாதனத்தில் இருக்கும். இறக்குமதி புதிய பதிவுகளைச் சேர்க்கும்; பழையவற்றை மாற்றாது.",
    "portfolio.exportCsv": "CSV ஏற்றுமதி", "portfolio.export": "JSON காப்பு", "portfolio.import": "இறக்குமதி",
    "schemes.xirrTitle": "11 மாத நிகர XIRR", "schemes.inputs": "திட்ட உள்ளீடுகள்",
    "alerts.title": "இலக்கு விலை எச்சரிக்கை", "alerts.notifyTitle": "உலாவி அறிவிப்புகள்", "alerts.enableNotify": "இயக்கு",
    "opt.title": "அமைப்புகள்", "opt.refresh": "விலையைப் புதுப்பி", "opt.theme": "தோற்றம்", "opt.lang": "மொழி", "opt.chime": "22K நாணய ஒலி",
    "share.title": "பகிர்வு அட்டை", "share.save": "படத்தைச் சேமி"
  };

  function translated(key, english) {
    return state.language === "ta" ? (UI_TRANSLATIONS[key] || english) : english;
  }

  function initLanguage() {
    const button = $("languageToggle");
    try { state.language = localStorage.getItem("gold_ui_language_next") === "ta" ? "ta" : "en"; } catch (_) {}
    const apply = language => {
      state.language = language === "ta" ? "ta" : "en";
      document.documentElement.lang = state.language;
      if (state.language === "ta" && typeof window.loadTamilFont === "function") {
        window.loadTamilFont();
      }
      document.querySelectorAll("[data-i18n]").forEach(el => {
        if (!el.dataset.enText) el.dataset.enText = el.textContent.trim();
        el.textContent = translated(el.dataset.i18n, el.dataset.enText);
      });
      document.querySelectorAll("[data-i18n-placeholder]").forEach(el => {
        if (!el.dataset.enPlaceholder) el.dataset.enPlaceholder = el.getAttribute("placeholder") || "";
        el.setAttribute("placeholder", translated(el.dataset.i18nPlaceholder, el.dataset.enPlaceholder));
      });
      if (button) {
        const labelEl = $("langToggleLabel");
        if (labelEl) labelEl.textContent = state.language === "ta" ? "English" : "தமிழ்";
        else button.textContent = state.language === "ta" ? "English" : "தமிழ்";
        button.setAttribute("aria-label", state.language === "ta" ? "Switch to English" : "தமிழுக்கு மாற்று");
        button.title = button.getAttribute("aria-label");
      }
      try { localStorage.setItem("gold_ui_language_next", state.language); } catch (_) {}
      if ($("calcPreset") && typeof window.renderCalculatorPresets === "function") window.renderCalculatorPresets();
      calculate();
    };
    if (button) button.onclick = () => apply(state.language === "ta" ? "en" : "ta");
    apply(state.language);
  }

  function initCalculatorPresets() {
    const select = $("calcPreset"), nameInput = $("calcPresetName"), saveButton = $("saveCalcPreset");
    if (!select || !saveButton || typeof GoldLocalTools === "undefined") return;
    const storageKey = "gold_calc_presets_next_v1";
    const readPresets = () => {
      try { return GoldLocalTools.normalizeCalculatorPresets(JSON.parse(localStorage.getItem(storageKey) || "[]")); }
      catch (_) { return []; }
    };
    const render = () => {
      const chosen = select.value;
      select.replaceChildren();
      const placeholder = document.createElement("option");
      placeholder.value = "";
      placeholder.textContent = translated("calc.choose", "Choose a setup…");
      select.appendChild(placeholder);
      readPresets().forEach((preset, index) => {
        const option = document.createElement("option");
        option.value = String(index);
        option.textContent = preset.name;
        select.appendChild(option);
      });
      if (chosen && Number(chosen) < select.options.length - 1) select.value = chosen;
    };
    window.renderCalculatorPresets = render;
    render();

    saveButton.onclick = () => {
      const name = String(nameInput ? nameInput.value : "").trim().slice(0, 32);
      if (!name) {
        showToast("Enter a name for this calculator setup");
        if (nameInput) nameInput.focus();
        return;
      }
      const presets = readPresets();
      const values = {};
      GoldLocalTools.CALC_FIELDS.forEach(id => { const field = $(id); values[id] = field ? field.value : ""; });
      const existing = presets.findIndex(item => item.name.toLowerCase() === name.toLowerCase());
      if (existing < 0 && presets.length >= 30) {
        showToast("Maximum of 30 saved setups reached");
        return;
      }
      if (existing >= 0) presets[existing] = { name, values };
      else presets.push({ name, values });
      try {
        localStorage.setItem(storageKey, JSON.stringify(presets));
        render();
        select.value = String(existing >= 0 ? existing : presets.length - 1);
        showToast(`Saved “${name}” on this device`);
      } catch (_) {
        showToast("Could not save this setup on this device");
      }
    };

    select.addEventListener("change", () => {
      const preset = readPresets()[Number(select.value)];
      if (!preset) return;
      Object.entries(preset.values).forEach(([id, value]) => { if ($(id)) $(id).value = value; });
      const mode = $("calcMode") ? $("calcMode").value : "value";
      $$(".calc-mode-btn").forEach(button => button.classList.toggle("active", button.dataset.mode === mode));
      ["weightChips", "makingChips"].forEach((groupId, index) => {
        const fieldId = index === 0 ? "weight" : "making";
        const value = $(fieldId) && $(fieldId).value;
        $$(`#${groupId} .chip`).forEach(chip => chip.classList.toggle("active", String(chip.dataset.val) === String(value)));
      });
      calculate();
      showToast(`Applied “${preset.name}”`);
    });
  }

  // Jeweller Bill Auditor & Bargaining Meter
  function auditJewellerBill() {
    const rate = currentMarketRate();
    if (!rate) {
      ["auditGoldVal", "auditFairMaking", "auditGstFee", "auditFairTotal"].forEach(id => {
        if ($(id)) $(id).textContent = "—";
      });
      const badge = $("meterBadge");
      const tip = $("auditBargainTip");
      if (badge) { badge.className = "meter-badge moderate"; badge.textContent = "Rate unavailable"; }
      if (tip) tip.textContent = "Bill comparison will appear when a verified Chennai 22K rate is available.";
      return;
    }
    const w = Math.max(0, numOr($("auditWeight"), 16));
    const quotedBill = Math.max(0, numOr($("auditShopPrice"), 0));
    const rawQuotedVa = $("auditVaPct") ? parseFloat($("auditVaPct").value) : NaN;
    const quotedVa = (Number.isFinite(rawQuotedVa) && rawQuotedVa >= 0) ? rawQuotedVa : null;
    const designType = $("auditType") ? $("auditType").value : "plain";

    const fairVaMap = { plain: 10.5, antique: 16.0, temple: 18.0, coin: 2.0 };
    const benchmarkVa = fairVaMap[designType] || 12.0;

    const goldVal = Math.round(w * rate);
    const fairMaking = Math.round(goldVal * (benchmarkVa / 100));
    const gstVal = Math.round((goldVal + fairMaking) * 0.03);
    const hallmarkFee = w > 0 ? 45 : 0;
    const fairTotal = goldVal + fairMaking + gstVal + hallmarkFee;

    if ($("auditGoldVal")) $("auditGoldVal").textContent = formatMoney(goldVal);
    if ($("auditFairMaking")) $("auditFairMaking").textContent = `${formatMoney(fairMaking)} (${benchmarkVa}%)`;
    if ($("auditGstFee")) $("auditGstFee").textContent = formatMoney(gstVal + hallmarkFee);
    if ($("auditFairTotal")) $("auditFairTotal").textContent = formatMoney(fairTotal);

    const badge = $("meterBadge");
    const tip = $("auditBargainTip");
    const vaNote = quotedVa !== null
      ? (() => {
          const vaDiff = quotedVa - benchmarkVa;
          const sign = vaDiff > 0 ? "+" : "";
          return ` (Quoted VA: <strong>${quotedVa.toFixed(1)}%</strong> vs ${benchmarkVa}% fair, ${sign}${vaDiff.toFixed(1)} pp)`;
        })()
      : "";

    if (quotedBill > 0 && fairTotal > 0 && badge && tip) {
      const diff = quotedBill - fairTotal;
      const diffPct = (diff / fairTotal) * 100;

      if (goldVal > 0 && quotedBill < goldVal * 0.9) {
        badge.className = "meter-badge overpriced";
        badge.textContent = "Below Melt — Verify!";
        tip.innerHTML = `⚠️ <strong>Suspiciously Low Quote:</strong> Quoted bill is below 90% of raw 22K gold value (${formatMoney(goldVal)}). Verify BIS 916 HUID purity and net weight before paying.${vaNote}`;
      } else if (diffPct <= 1.0) {
        badge.className = "meter-badge fair";
        badge.textContent = "Fair Deal";
        tip.innerHTML = `✅ <strong>Excellent Deal:</strong> Quoted price matches the official Chennai benchmark. No excessive markup detected.${vaNote}`;
      } else if (diffPct <= 4.5) {
        badge.className = "meter-badge moderate";
        badge.textContent = "Moderate Markup";
        tip.innerHTML = `⚠️ <strong>Shop Markup:</strong> Quoted bill is <strong>+${formatMoney(diff)}</strong> above fair benchmark. Ask the salesperson to waive ₹${Math.round(diff * 0.7)} from making charges.${vaNote}`;
      } else {
        badge.className = "meter-badge overpriced";
        badge.textContent = "Overpriced — Bargain!";
        tip.innerHTML = `🚨 <strong>Overcharge Alert:</strong> Quoted price has <strong>+${formatMoney(diff)} (+${diffPct.toFixed(1)}%)</strong> excess margin! Counter-offer with <strong>${formatMoney(fairTotal + 1000)}</strong> or walk to an alternative showroom in T. Nagar / Sowcarpet.${vaNote}`;
      }
    } else if (badge && tip) {
      badge.className = "meter-badge moderate";
      badge.textContent = "Enter Shop Quote";
      tip.innerHTML = `Enter the showroom's quoted bill total to check markup against the Chennai benchmark.${vaNote}`;
    }
  }

  function initBillAuditor() {
    ["auditWeight", "auditType", "auditShopPrice", "auditVaPct"].forEach(id => {
      const el = $(id);
      if (el) {
        el.addEventListener("input", auditJewellerBill);
        el.addEventListener("change", auditJewellerBill);
      }
    });
  }

  // Old Gold Melt & Exchange Valuation
  function calculateOldGoldMelt() {
    const rate = currentMarketRate();
    if (!rate) {
      ["meltPureGrams", "meltLossGrams", "meltCashVal", "meltExchangeVal"].forEach(id => {
        if ($(id)) $(id).textContent = "—";
      });
      return;
    }
    const w = Math.max(0, numOr($("meltWeight"), 24));
    const purityKey = $("meltPurity") ? $("meltPurity").value : "916";

    const purityFractions = { "999": 0.999, "916": 0.916, "850": 0.850, "750": 0.750 };
    const purity = purityFractions[purityKey] || 0.916;

    const meltLossGrams = w * 0.015;
    const netGrams = Math.max(0, w - meltLossGrams);
    const pure22kEquiv = (netGrams * purity) / 0.916;

    const exchangeVal = Math.round(pure22kEquiv * rate);
    const cashVal = Math.round(exchangeVal * 0.98);

    if ($("meltPureGrams")) $("meltPureGrams").textContent = pure22kEquiv.toFixed(2) + "g (22K equiv)";
    if ($("meltLossGrams")) $("meltLossGrams").textContent = (meltLossGrams > 0 ? "-" : "") + meltLossGrams.toFixed(2) + "g (1.5%)";
    if ($("meltCashVal")) $("meltCashVal").textContent = formatMoney(cashVal);
    if ($("meltExchangeVal")) $("meltExchangeVal").textContent = formatMoney(exchangeVal);
  }

  function initOldGoldMelt() {
    ["meltWeight", "meltPurity"].forEach(id => {
      const el = $(id);
      if (el) {
        el.addEventListener("input", calculateOldGoldMelt);
        el.addEventListener("change", calculateOldGoldMelt);
      }
    });
  }

  // ==========================================================================
  // 8. TAB 4: SCHEMES & GOLD PORTFOLIO TRACKER
  // ==========================================================================
  function calculateGoldSchemeVsSip() {
    const rate = currentMarketRate();
    if (!rate) {
      ["schemeGoldGrams", "schemeXirrVal", "schemeSipGrams", "schemeSipXirr", "schemeTotalPaid", "schemeVaSavings", "schemeBreakevenRate", "schemeAdvantageGrams"].forEach(id => {
        if ($(id)) $(id).textContent = "—";
      });
      const badge = $("schemeVerdictBadge");
      const tip = $("schemeVerdictTip");
      if (badge) { badge.className = "meter-badge moderate"; badge.textContent = "Rate unavailable"; }
      if (tip) tip.textContent = "Scheme comparison will appear when a verified Chennai 22K rate is available.";
      return;
    }
    const monthlyAmt = Math.max(0, numOr($("schemeMonthlyAmount"), 10000));
    const profile = $("schemeJewellerProfile") ? $("schemeJewellerProfile").value : "grt";
    const vaPct = Math.max(0, Math.min(100, numOr($("schemeVaPct"), 14)));
    const growthPct = Math.max(-95, Math.min(200, numOr($("schemeGrowthPct"), 10)));

    if (monthlyAmt <= 0) {
      ["schemeGoldGrams", "schemeXirrVal", "schemeSipGrams", "schemeSipXirr", "schemeTotalPaid", "schemeVaSavings", "schemeBreakevenRate", "schemeAdvantageGrams"].forEach(id => {
        if ($(id)) $(id).textContent = "—";
      });
      const badge = $("schemeVerdictBadge");
      const tip = $("schemeVerdictTip");
      if (badge) { badge.className = "meter-badge moderate"; badge.textContent = "Enter monthly amount"; }
      if (tip) tip.textContent = "Enter a monthly installment greater than ₹0 to compare schemes.";
      return;
    }

    const comparison = (typeof SchemeOptimizer !== "undefined" && typeof SchemeOptimizer.compareSchemes === "function")
      ? SchemeOptimizer.compareSchemes(monthlyAmt, rate, { vaPct, growthPct, gstPct: 3, huidFee: 45 })
      : null;

    if (comparison && comparison.profiles && comparison.profiles[profile] && comparison.coinSip) {
      const active = comparison.profiles[profile];
      const coin = (profile === "tanishq" && comparison.coinSipTanishq) ? comparison.coinSipTanishq : comparison.coinSip;
      const isWeightModel = profile === "grt" || profile === "lalitha";
      const activeGrams = Number(active.gramsObtained) || 0;
      const coinGrams = Number(coin.gramsObtained) || 0;
      const netXirr = Number.isFinite(active.postTaxNetXIRRPct) ? active.postTaxNetXIRRPct : active.effectiveXIRRPct;
      const coinXirr = Number.isFinite(coin.effectiveXIRRPct) ? coin.effectiveXIRRPct : null;
      const breakevenPrice = Math.round(Number(profile === "tanishq" ? comparison.breakevenVsTanishq : comparison.breakevenVsKalyan) || rate);
      const breakevenPct = ((breakevenPrice - rate) / rate) * 100;
      if ($("schemeCardTitle") && state.language !== "ta") {
        $("schemeCardTitle").textContent = `${active.months}-Month Scheme Net XIRR`;
      }

      if ($("schemeGoldGrams")) $("schemeGoldGrams").textContent = activeGrams.toFixed(3) + "g";
      if ($("schemeXirrVal")) $("schemeXirrVal").textContent = Number.isFinite(netXirr) ? `${netXirr.toFixed(1)}% p.a. net` : "—";
      if ($("schemeSipGrams")) $("schemeSipGrams").textContent = coinGrams.toFixed(3) + "g";
      if ($("schemeSipXirr")) $("schemeSipXirr").textContent = coinXirr !== null ? `${coinXirr.toFixed(1)}% p.a.` : "—";
      if ($("schemeTotalPaid")) $("schemeTotalPaid").textContent = `${formatMoney(active.totalDeposited)} (${active.months} mo)`;
      if ($("schemeVaSavings")) {
        $("schemeVaSavings").textContent = isWeightModel
          ? formatMoney(active.vaWaivedAmount)
          : `${formatMoney(active.bonusAmount || 0)} (Bonus)`;
      }
      if ($("schemeBreakevenRate")) {
        $("schemeBreakevenRate").textContent = `${formatMoney(breakevenPrice)}/g (${breakevenPct >= 0 ? "+" : ""}${breakevenPct.toFixed(1)}%)`;
      }

      const deltaGrams = activeGrams - coinGrams;
      const deltaPct = coinGrams > 0 ? (deltaGrams / coinGrams) * 100 : 0;
      if ($("schemeAdvantageGrams")) {
        $("schemeAdvantageGrams").textContent = `${deltaGrams >= 0 ? "+" : ""}${deltaGrams.toFixed(3)}g (${deltaPct >= 0 ? "+" : ""}${deltaPct.toFixed(1)}%)`;
        $("schemeAdvantageGrams").style.color = deltaGrams >= 0 ? "var(--good)" : "var(--bad)";
      }

      const verdictBadge = $("schemeVerdictBadge");
      const verdictTip = $("schemeVerdictTip");
      if (verdictBadge && verdictTip) {
        const capNote = isWeightModel && Number.isFinite(active.vaWaiverCapPct) && vaPct > active.vaWaiverCapPct
          ? ` Waiver capped at <strong>${active.vaWaiverCapPct}%</strong> (residual <strong>${(vaPct - active.vaWaiverCapPct).toFixed(1)}%</strong> payable).`
          : "";
        const preTaxStr = Number.isFinite(active.preTaxXIRRPct) ? `${active.preTaxXIRRPct.toFixed(1)}%` : "—";
        const taxNote = ` Includes 3% GST + ₹45 HUID (post-tax net XIRR; pre-tax ${preTaxStr}).`;
        const beatsCoin = activeGrams >= coinGrams;
        if (isWeightModel) {
          verdictBadge.className = beatsCoin ? "meter-badge fair" : "meter-badge moderate";
          verdictBadge.textContent = beatsCoin ? "Weight Scheme Wins" : "Compare Coin SIP";
          verdictTip.innerHTML = `⚖️ <strong>Quantitative Verdict:</strong> The <strong>Weight-based Model (${profile.toUpperCase()})</strong> locks in gold weight monthly (DCA) and waives making charges up to <strong>${active.effectiveVaWaivedPct}%</strong> at month ${active.maturityMonths}.${capNote} Breakeven vs cash chit: <strong>${formatMoney(breakevenPrice)}/g</strong>.${taxNote}`;
        } else {
          verdictBadge.className = beatsCoin ? "meter-badge fair" : "meter-badge moderate";
          verdictBadge.textContent = beatsCoin ? "Cash Bonus Model" : "Coin SIP More Grams";
          const bonusPct = Math.round((Number(active.bonusFraction) || 0) * 100);
          verdictTip.innerHTML = `⚠️ <strong>Cash Chit Analysis (${profile.toUpperCase()}):</strong> Pays ${active.months} installments with a <strong>${bonusPct}%</strong> 1-month bonus at month ${active.maturityMonths}, locking gold rate only at maturity (matched vs ${coin.months}m Coin SIP). If gold passes <strong>${formatMoney(breakevenPrice)}/g (${breakevenPct >= 0 ? "+" : ""}${breakevenPct.toFixed(1)}%)</strong>, a weight chit yields more grams.${taxNote}`;
        }
      }
      return;
    }

    const monthlyFactor = Math.pow(1.0 + growthPct / 100.0, 1.0 / 12.0);
    const monthlyPrices = [];
    for (let i = 0; i < 11; i++) {
      monthlyPrices.push(rate * Math.pow(monthlyFactor, i));
    }
    const maturityPrice = rate * Math.pow(monthlyFactor, 12);
    const totalPaid = monthlyAmt * 11;

    // Weight Scheme accumulation
    let weightGrams = 0;
    for (let i = 0; i < 11; i++) {
      weightGrams += monthlyAmt / monthlyPrices[i];
    }
    const weightVaSavings = Math.round(weightGrams * maturityPrice * (vaPct / 100));
    const weightJewelleryVal = Math.round(weightGrams * maturityPrice * (1 + vaPct / 100));

    // Cash Scheme accumulation
    const cashVoucherVal = monthlyAmt * 12;
    const cashGrams = cashVoucherVal / (maturityPrice * (1 + vaPct / 100));
    const cashBonus = monthlyAmt;

    // Direct Physical Coin SIP
    let coinGrams = 0;
    for (let i = 0; i < 11; i++) {
      coinGrams += monthlyAmt / (monthlyPrices[i] * 1.02 * 1.03);
    }
    const coinLiquidVal = Math.round(coinGrams * maturityPrice * 0.99);

    // Harmonic mean breakeven
    let invSum = 0;
    for (let i = 0; i < 11; i++) {
      invSum += 1.0 / monthlyPrices[i];
    }
    const harmonicMean = 11.0 / invSum;
    const optBreakeven = (typeof SchemeOptimizer !== "undefined" && typeof SchemeOptimizer.computeBreakevenPrice === "function")
      ? SchemeOptimizer.computeBreakevenPrice(harmonicMean, vaPct, 1.0)
      : null;
    const breakevenPrice = Number.isFinite(optBreakeven)
      ? Math.round(optBreakeven)
      : Math.round(harmonicMean * (12.0 / 11.0) / (1 + vaPct / 100));
    const breakevenPct = ((breakevenPrice - rate) / rate) * 100;

    // Effective XIRR (true signed Newton-Raphson via SchemeOptimizer)
    const computeSignedXirr = (finalVal) => {
      if (typeof SchemeOptimizer !== "undefined" && typeof SchemeOptimizer.solveXIRR === "function") {
        const flows = [];
        const base = new Date(2026, 0, 1);
        for (let i = 0; i < 11; i++) {
          const d = new Date(base);
          d.setMonth(d.getMonth() + i);
          flows.push({ amount: -monthlyAmt, date: d });
        }
        const maturity = new Date(base);
        maturity.setMonth(maturity.getMonth() + 12);
        flows.push({ amount: finalVal, date: maturity });
        const x = SchemeOptimizer.solveXIRR(flows);
        if (Number.isFinite(x)) return (x * 100).toFixed(1);
      }
      if (!Number.isFinite(totalPaid) || totalPaid <= 0) return null;
      const totalRet = (finalVal - totalPaid) / totalPaid;
      return Number.isFinite(totalRet) ? ((totalRet / 0.54) * 100).toFixed(1) : null;
    };
    const weightXIRR = computeSignedXirr(weightJewelleryVal);
    const cashXIRR = computeSignedXirr(cashVoucherVal);
    const coinXIRR = computeSignedXirr(coinLiquidVal);

    const isWeightModel = (profile === "grt" || profile === "lalitha");
    const activeSchemeGrams = isWeightModel ? weightGrams : cashGrams;
    const activeSchemeXirr = isWeightModel ? weightXIRR : cashXIRR;

    if ($("schemeGoldGrams")) $("schemeGoldGrams").textContent = activeSchemeGrams.toFixed(3) + "g";
    if ($("schemeXirrVal")) $("schemeXirrVal").textContent = activeSchemeXirr !== null ? activeSchemeXirr + "% p.a." : "—";
    if ($("schemeSipGrams")) $("schemeSipGrams").textContent = coinGrams.toFixed(3) + "g";
    if ($("schemeSipXirr")) $("schemeSipXirr").textContent = coinXIRR !== null ? coinXIRR + "% p.a." : "—";
    if ($("schemeTotalPaid")) $("schemeTotalPaid").textContent = `${formatMoney(totalPaid)} (11 mo)`;
    if ($("schemeVaSavings")) $("schemeVaSavings").textContent = isWeightModel ? formatMoney(weightVaSavings) : `${formatMoney(cashBonus)} (Bonus)`;
    if ($("schemeBreakevenRate")) $("schemeBreakevenRate").textContent = `${formatMoney(breakevenPrice)}/g (${breakevenPct >= 0 ? "+" : ""}${breakevenPct.toFixed(1)}%)`;

    const deltaGrams = activeSchemeGrams - coinGrams;
    const deltaPct = coinGrams > 0 ? (deltaGrams / coinGrams) * 100 : 0;
    if ($("schemeAdvantageGrams")) {
      $("schemeAdvantageGrams").textContent = `${deltaGrams >= 0 ? "+" : ""}${deltaGrams.toFixed(3)}g (${deltaPct >= 0 ? "+" : ""}${deltaPct.toFixed(1)}%)`;
      $("schemeAdvantageGrams").style.color = deltaGrams >= 0 ? "var(--good)" : "var(--bad)";
    }

    const verdictBadge = $("schemeVerdictBadge");
    const verdictTip = $("schemeVerdictTip");
    if (verdictBadge && verdictTip) {
      if (isWeightModel) {
        verdictBadge.className = "meter-badge fair";
        verdictBadge.textContent = "Weight Scheme Wins";
        verdictTip.innerHTML = `⚖️ <strong>Quantitative Verdict:</strong> For jewellery buyers, the <strong>Weight-based Model (GRT/Lalitha)</strong> outperforms because it locks in gold weight every month (DCA) and waives making charges up to <strong>${vaPct}%</strong> at maturity. Breakeven against cash chits requires gold to reach <strong>${formatMoney(breakevenPrice)}/g</strong>.`;
      } else {
        verdictBadge.className = "meter-badge moderate";
        verdictBadge.textContent = "Cash Bonus Model";
        verdictTip.innerHTML = `⚠️ <strong>Cash Chit Analysis (Tanishq/Kalyan):</strong> You receive 1 month bonus (equivalent to ~15.8% XIRR), but gold price is locked only at month 12. If gold rallies more than <strong>+${breakevenPct.toFixed(1)}%</strong>, a weight-based chit would have accumulated more grams!`;
      }
    }
  }

  function initSchemes() {
    ["schemeMonthlyAmount", "schemeJewellerProfile", "schemeVaPct", "schemeGrowthPct"].forEach(id => {
      const el = $(id);
      if (el) {
        el.addEventListener("input", calculateGoldSchemeVsSip);
        el.addEventListener("change", calculateGoldSchemeVsSip);
      }
    });
  }

  // Personal Gold Portfolio Ledger
  function initPortfolio() {
    try {
      const storedLots = JSON.parse(localStorage.getItem("gold_portfolio_lots") || "[]");
      state.portfolioLots = Array.isArray(storedLots) && typeof GoldLocalTools !== "undefined"
        ? storedLots.map(GoldLocalTools.cleanLot).filter(Boolean).slice(0, GoldLocalTools.MAX_LOTS)
        : [];
    } catch (_) {
      state.portfolioLots = [];
    }

    const dateInput = $("portDate");
    const weightInput = $("portWeight");
    const rateInput = $("portRate");
    const noteInput = $("portNote");
    const addBtn = $("portAddBtn");
    const tableBody = $("portBody");

    if (dateInput) {
      const todayStr = (state.live && state.live.date) || todayISTDateStr();
      dateInput.value = todayStr;
      autoFillRate(todayStr);
      dateInput.addEventListener("change", () => autoFillRate(dateInput.value));
    }

    function autoFillRate(dStr) {
      if (!rateInput) return;
      if (state.history.length) {
        const match = getDailyBenchmarks(state.history).find(h => h.date === dStr);
        if (match && match.rate_22k) {
          rateInput.value = match.rate_22k;
          return;
        }
      }
      if (state.live && state.live.rate_22k) {
        rateInput.value = state.live.rate_22k;
      }
    }

    // Weight quick chips
    $$("#portWeightChips .chip").forEach(chip => {
      chip.onclick = () => {
        if (typeof GoldAudio !== "undefined" && GoldAudio.haptic) GoldAudio.haptic(10);
        $$("#portWeightChips .chip").forEach(c => c.classList.remove("active"));
        chip.classList.add("active");
        if (weightInput) weightInput.value = chip.dataset.val;
      };
    });

    if (addBtn) {
      addBtn.onclick = () => {
        const w = parseFloat(weightInput ? weightInput.value : 0);
        const r = parseFloat(rateInput ? rateInput.value : 0);
        const d = (dateInput && dateInput.value) || todayISTDateStr();
        const n = ((noteInput && noteInput.value) || "Holding lot").trim();

        if (state.portfolioLots.length >= GoldLocalTools.MAX_LOTS) {
          showToast("Portfolio limit reached (500 lots). Export a backup before adding more.");
          return;
        }
        if (!Number.isFinite(w) || !Number.isFinite(r) || !GoldLocalTools.validDate(d) || w <= 0 || r <= 0) {
          showToast("Enter a valid purchase date, weight, and buy rate");
          return;
        }

        if (typeof GoldAudio !== "undefined" && GoldAudio.haptic) GoldAudio.haptic(15);
        if (typeof GoldAudio !== "undefined" && GoldAudio.playCoinChime) GoldAudio.playCoinChime(0.9);

        const newLot = GoldLocalTools.cleanLot({
          id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
          date: d,
          weight: w,
          rate: r,
          note: n,
          createdAt: new Date().toISOString()
        });
        if (!newLot) { showToast("Check the purchase weight and rate limits"); return; }
        state.portfolioLots.push(newLot);

        try {
          localStorage.setItem("gold_portfolio_lots", JSON.stringify(state.portfolioLots));
        } catch (_) {
          state.portfolioLots.pop();
          showToast("Could not save this purchase on the device");
          return;
        }

        if (noteInput) noteInput.value = "";
        const addDrawer = $("portAddDrawer");
        if (addDrawer) addDrawer.open = false;
        renderPortfolio();
        showToast(`Saved ${w}g lot to portfolio!`);
      };
    }

    if (tableBody) {
      tableBody.onclick = e => {
        const delBtn = e.target.closest(".port-del-btn");
        if (!delBtn) return;
        const idx = parseInt(delBtn.dataset.idx, 10);
        if (Number.isInteger(idx) && idx >= 0 && idx < state.portfolioLots.length) {
          const [removedLot] = state.portfolioLots.splice(idx, 1);
          try {
            localStorage.setItem("gold_portfolio_lots", JSON.stringify(state.portfolioLots));
          } catch (_) {
            state.portfolioLots.splice(idx, 0, removedLot);
            showToast("Could not update the portfolio on this device");
            return;
          }
          renderPortfolio();
          showToast("Lot deleted from portfolio");
        }
      };
    }

    renderPortfolio();
  }

  function initPortfolioBackup() {
    const exportCsvBtn = $("exportPortfolioCsv");
    if (exportCsvBtn) exportCsvBtn.onclick = () => {
      if (!state.portfolioLots.length) { showToast("No holdings to export"); return; }
      const rate = currentMarketRate() || 0;
      const matrix = [["Date", "Note", "Weight_g", "Buy_Rate_INR", "Invested_INR", "Current_Value_INR", "PnL_INR"]];
      state.portfolioLots.forEach(l => {
        const w = Number(l.weight) || 0, r = Number(l.rate) || 0, inv = Math.round(w * r);
        const cur = rate ? Math.round(w * rate) : "";
        const pnl = rate ? cur - inv : "";
        matrix.push([l.date, l.note || "Holding lot", w.toFixed(2), r, inv, cur, pnl]);
      });
      const csvText = (typeof GoldLocalTools !== "undefined" && typeof GoldLocalTools.buildCsv === "function")
        ? GoldLocalTools.buildCsv(matrix)
        : "\uFEFF" + matrix.map(row => row.map(v => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
      const blob = new Blob([csvText], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `22k-next-vault-${todayISTDateStr()}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast("Vault CSV exported");
    };

    const exportButton = $("exportPortfolio");
    const importInput = $("importPortfolioFile");
    if (typeof GoldLocalTools === "undefined") return;

    if (exportButton) exportButton.onclick = () => {
      const payload = {
        format: "22k-next-portfolio",
        version: 1,
        exportedAt: new Date().toISOString(),
        lots: state.portfolioLots.map(GoldLocalTools.cleanLot).filter(Boolean)
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `22k-next-portfolio-${todayISTDateStr()}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast("Portfolio backup downloaded");
    };

    if (importInput) importInput.addEventListener("change", async () => {
      const file = importInput.files && importInput.files[0];
      importInput.value = "";
      if (!file) return;
      try {
        const parsed = GoldLocalTools.parsePortfolioBackup(await file.text(), file.size);
        const merged = GoldLocalTools.mergePortfolioLots(state.portfolioLots, parsed.lots);
        if (!merged.addedCount) {
          showToast("All backup lots already exist; nothing changed");
          return;
        }
        localStorage.setItem("gold_portfolio_lots", JSON.stringify(merged.lots));
        state.portfolioLots = merged.lots;
        renderPortfolio();
        const skipped = parsed.skippedCount ? ` · ${parsed.skippedCount} invalid skipped` : "";
        showToast(`Added ${merged.addedCount} lot${merged.addedCount === 1 ? "" : "s"}; existing holdings kept${skipped}`);
      } catch (error) {
        showToast(error && error.message ? error.message : "Could not read portfolio backup");
      }
    });
  }

  function renderPortfolio() {
    const tableBody = $("portBody");
    const totalGramsEl = $("portTotalGrams");
    const totalSovEl = $("portTotalSov");
    const totalInvestedEl = $("portTotalInvested");
    const avgBuyRateEl = $("portAvgBuyRate");
    const totalCurrentEl = $("portTotalCurrent");
    const netProfitEl = $("portNetProfit");
    const cagrEl = $("portCagrText");
    const headerSummaryEl = $("portfolioHeaderSummary");

    if (!tableBody) return;
    const currentRate = currentMarketRate();

    if (!state.portfolioLots.length) {
      tableBody.innerHTML = `<tr class="port-empty-row"><td colspan="6" style="text-align:center; padding:16px 0; color:var(--ink-muted);">No purchases saved yet. Tap &ldquo;+ Add Gold Purchase Lot&rdquo; above!</td></tr>`;
      if (totalGramsEl) totalGramsEl.textContent = "0.00g";
      if (totalSovEl) totalSovEl.textContent = "0.00 Sovereigns";
      if (totalInvestedEl) totalInvestedEl.textContent = "₹0";
      if (avgBuyRateEl) avgBuyRateEl.textContent = "₹0/g avg";
      if (totalCurrentEl) totalCurrentEl.textContent = "₹0";
      if (netProfitEl) { netProfitEl.textContent = "₹0 (0.0%)"; netProfitEl.className = "profit-val"; }
      if (cagrEl) cagrEl.textContent = "—";
      if (headerSummaryEl) headerSummaryEl.textContent = "0.0g tracked";
      return;
    }

    let totWeight = 0;
    let totCost = 0;
    let totVal = 0;
    let weightedDays = 0;
    const nowMs = Date.now();

    tableBody.innerHTML = state.portfolioLots.map((lot, idx) => {
      const w = Number(lot.weight) || 0;
      const r = Number(lot.rate) || 0;
      const cost = w * r;
      const cur = currentRate === null ? null : w * currentRate;
      const pnl = cur === null ? null : cur - cost;
      const pnlPct = pnl !== null && cost > 0 ? (pnl / cost) * 100 : 0;
      const isUp = pnl !== null && pnl >= 0;

      totWeight += w;
      totCost += cost;
      if (cur !== null) totVal += cur;

      const pMs = parseLocalDateMs(lot.date);
      const days = Number.isFinite(pMs) ? Math.max(1, Math.round((nowMs - pMs) / (1000 * 60 * 60 * 24))) : 1;
      weightedDays += days * cost;

      const safeDate = escapeHTML(dateText(String(lot.date || "")));
      const safeNote = escapeHTML(lot.note || "Holding lot");
      return `
        <tr>
          <td><strong>${safeDate}</strong><br><small style="color:var(--ink-muted);">${safeNote}</small></td>
          <td><b>${w.toFixed(2)}g</b><br><small style="color:var(--ink-secondary);">${(w / 8).toFixed(2)} Sov</small></td>
          <td>${formatMoney(r)}<br><small style="color:var(--ink-muted);">${formatMoney(cost)}</small></td>
          <td><b>${cur === null ? "—" : formatMoney(cur)}</b></td>
          <td style="color:${pnl === null ? "var(--ink-muted)" : isUp ? "var(--good)" : "var(--bad)"}; font-weight:700;">${pnl === null ? "—" : `${isUp ? "+" : ""}${formatMoney(pnl)}<br><small>${isUp ? "+" : ""}${pnlPct.toFixed(1)}%</small>`}</td>
          <td><button class="port-del-btn" data-idx="${idx}" type="button" title="Delete purchase lot" aria-label="Delete purchase lot" style="border:none;background:transparent;cursor:pointer;color:var(--ink-muted);font-size:14px;">✕</button></td>
        </tr>
      `;
    }).join("");

    const netPnl = currentRate === null ? null : totVal - totCost;
    const netPnlPct = netPnl !== null && totCost > 0 ? (netPnl / totCost) * 100 : null;
    const avgDays = totCost > 0 ? weightedDays / totCost : 1;
    let cagr = 0;
    if (totCost > 0 && totVal > 0 && avgDays >= 30) {
      cagr = (Math.pow(totVal / totCost, 365 / avgDays) - 1) * 100;
    }

    if (totalGramsEl) totalGramsEl.textContent = totWeight.toFixed(2) + "g";
    if (totalSovEl) totalSovEl.textContent = (totWeight / 8).toFixed(2) + " Sovereigns";
    if (totalInvestedEl) totalInvestedEl.textContent = formatMoney(totCost);
    if (avgBuyRateEl) avgBuyRateEl.textContent = totWeight > 0 ? `${formatMoney(totCost / totWeight)}/g avg` : "₹ 0/g";
    if (totalCurrentEl) totalCurrentEl.textContent = currentRate === null ? "—" : formatMoney(totVal);
    if (netProfitEl) {
      netProfitEl.textContent = netPnl === null ? "— (rate unavailable)" : `${netPnl >= 0 ? "+" : ""}${formatMoney(netPnl)} (${netPnlPct >= 0 ? "+" : ""}${netPnlPct.toFixed(1)}%)`;
      netProfitEl.className = "profit-val " + (netPnl === null ? "" : netPnl >= 0 ? "positive" : "negative");
    }
    if (cagrEl) {
      cagrEl.textContent = netPnl === null ? "Rate unavailable" : avgDays >= 30 ? `${cagr >= 0 ? "+" : ""}${cagr.toFixed(1)}% p.a. CAGR (${Math.round(avgDays)}d avg)` : `${Math.round(avgDays)}d avg hold`;
    }
    if (headerSummaryEl) {
      headerSummaryEl.textContent = `${totWeight.toFixed(1)}g tracked · ${netPnl === null ? "value unavailable" : `${netPnl >= 0 ? "+" : ""}${formatMoney(netPnl)}`}`;
    }
  }

  // ==========================================================================
  // 9. TARGET PRICE WATCHDOG (Card & Modal Bottom Sheet)
  // ==========================================================================
  function initTargetWatchdog() {
    const backdrop = $("sheetBackdrop");
    const sheet = $("alarmSheet");
    const openBtn = $("openAlarmBtn");
    const closeBtn = $("closeAlarmBtn");
    if (!sheet || !backdrop) return;

    const openSheet = event => {
      if (sheet.classList.contains("active")) return;
      if (typeof GoldAudio !== "undefined" && GoldAudio.haptic) GoldAudio.haptic(10);
      if (openBtn) openBtn.setAttribute("aria-expanded", "true");
      enterModalA11y(sheet, event && event.currentTarget ? event.currentTarget : document.activeElement, closeBtn);
    };

    const closeSheet = () => {
      if (!sheet.classList.contains("active")) return;
      if (openBtn) openBtn.setAttribute("aria-expanded", "false");
      exitModalA11y(sheet);
    };

    if (openBtn) openBtn.onclick = openSheet;
    if (closeBtn) closeBtn.onclick = closeSheet;
    if (backdrop) backdrop.addEventListener("click", () => {
      if (isTopModalSheet(sheet)) closeSheet();
    });

    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && isTopModalSheet(sheet)) {
        event.preventDefault();
        closeSheet();
      }
    });
    sheet.addEventListener("keydown", event => trapSheetFocus(sheet, event));

    const setAlarm = inputId => {
      const el = $(inputId);
      const val = parseFloat(el ? el.value : 0);
      if (!Number.isFinite(val) || val <= 0) {
        showToast("Enter a valid target rate");
        return;
      }
      state._notifiedTarget = false;
      state._alertedTargetKey = null;
      state.alerts = [{ target_rate: val, active: true, created_at: new Date().toISOString() }];
      try {
        localStorage.setItem("gold_target_alerts", JSON.stringify(state.alerts));
      } catch (_) {}

      if (typeof GoldAudio !== "undefined" && GoldAudio.playCoinChime) GoldAudio.playCoinChime(1.0);
      if (typeof GoldAudio !== "undefined" && GoldAudio.haptic) GoldAudio.haptic(20);

      showToast(`Target alarm set for ${formatMoney(val)}!`);
      closeSheet();
      checkTargetPrice(state.live);
    };

    const cardSetBtn = $("setAlarmBtn");
    if (cardSetBtn) {
      cardSetBtn.onclick = () => setAlarm("targetRateInput");
    }

    const modalSetBtn = $("modalSetAlarmBtn");
    if (modalSetBtn) {
      modalSetBtn.onclick = () => setAlarm("modalTargetRateInput");
    }

    const clearBtn = $("clearAlarmBtn");
    if (clearBtn) {
      clearBtn.onclick = () => {
        state.alerts = [];
        state._notifiedTarget = false;
        state._alertedTargetKey = null;
        try { localStorage.removeItem("gold_target_alerts"); } catch (_) {}
        if ($("activeAlarmStatus")) $("activeAlarmStatus").textContent = "";
        clearBtn.hidden = true;
        showToast("Price alarm cleared");
      };
    }

    const notifyBtn = $("enableNotifyBtn");
    const notifyStatus = $("notifyStatusText");
    const syncNotifyUI = () => {
      if (!notifyStatus || !notifyBtn) return;
      if (typeof Notification === "undefined") {
        notifyStatus.textContent = "Not supported in this browser";
        notifyBtn.disabled = true;
        return;
      }
      if (Notification.permission === "granted") {
        notifyStatus.textContent = translated("alerts.notifyOnDesc", "Enabled for target price alerts");
        notifyBtn.textContent = translated("alerts.notifyOn", "On");
      } else if (Notification.permission === "denied") {
        notifyStatus.textContent = translated("alerts.notifyBlockedDesc", "Blocked in browser settings");
        notifyBtn.textContent = translated("alerts.notifyBlocked", "Blocked");
      } else {
        notifyStatus.textContent = translated("alerts.notifyOptDesc", "Optional alert alongside coin chime");
        notifyBtn.textContent = translated("alerts.enableNotify", "Enable");
      }
    };
    syncNotifyUI();
    if (notifyBtn && typeof Notification !== "undefined") {
      notifyBtn.addEventListener("click", async () => {
        if (Notification.permission === "granted") { showToast("Notifications already enabled"); return; }
        try {
          await Notification.requestPermission();
          syncNotifyUI();
          if (Notification.permission === "granted") showToast("Price notifications enabled");
        } catch (_) {}
      });
    }

    try {
      const parsed = JSON.parse(localStorage.getItem("gold_target_alerts") || "[]");
      state.alerts = Array.isArray(parsed)
        ? parsed.filter(a => a && typeof a === "object" && Number.isFinite(Number(a.target_rate)) && Number(a.target_rate) > 0)
            .map(a => ({ target_rate: Number(a.target_rate), active: Boolean(a.active), created_at: a.created_at || "" }))
        : [];
    } catch (_) {
      state.alerts = [];
    }
    if ($("clearAlarmBtn")) $("clearAlarmBtn").hidden = !state.alerts.some(a => a.active);
  }

  function checkTargetPrice(live) {
    const clearBtn = $("clearAlarmBtn");
    const statusEl = $("activeAlarmStatus");
    if (!live || !state.alerts.length) {
      if (clearBtn) clearBtn.hidden = true;
      return;
    }
    const r22 = Number(live.rate_22k);

    const alert = state.alerts[0];
    if (!alert || !alert.active || !Number.isFinite(Number(alert.target_rate)) || Number(alert.target_rate) <= 0) {
      if (statusEl) statusEl.textContent = "";
      if (clearBtn) clearBtn.hidden = true;
      return;
    }
    if (clearBtn) clearBtn.hidden = false;

    const target = Number(alert.target_rate);
    const diff = r22 - target;

    if (r22 <= target) {
      if (statusEl) {
        statusEl.textContent = `🎉 Target achieved: ${formatMoney(target)} reached! (Live: ${formatMoney(r22)})`;
        statusEl.style.color = "var(--good)";
      }
      const alertKey = `${target}:${live.date || ""}`;
      if (state._alertedTargetKey !== alertKey) {
        state._alertedTargetKey = alertKey;
        if (typeof GoldAudio !== "undefined" && GoldAudio.playCoinChime) {
          GoldAudio.playCoinChime(1.0);
          GoldAudio.haptic(30);
        }
        showToast(`Target Reached: Au 22K is ${formatMoney(r22)}!`);
      }
      if (typeof Notification !== "undefined" && Notification.permission === "granted" && !state._notifiedTarget) {
        state._notifiedTarget = true;
        const notifTitle = "Chennai 22K Target Reached";
        const notifOpts = {
          body: `22K Hallmark hit ${formatMoney(r22)}/g (target ${formatMoney(target)}/g).`,
          icon: "icon-192.png"
        };
        if (navigator.serviceWorker && navigator.serviceWorker.ready) {
          navigator.serviceWorker.ready
            .then(reg => (reg && typeof reg.showNotification === "function")
              ? reg.showNotification(notifTitle, notifOpts)
              : new Notification(notifTitle, notifOpts))
            .catch(() => { try { new Notification(notifTitle, notifOpts); } catch (_) {} });
        } else {
          try { new Notification(notifTitle, notifOpts); } catch (_) {}
        }
      }
    } else {
      if (statusEl) {
        statusEl.textContent = `Active Alarm: ${formatMoney(target)}/g (₹${diff} away from target)`;
        statusEl.style.color = "var(--gold-primary)";
      }
    }
  }

  function initSettingsSheet() {
    const openBtn = $("openSettingsBtn");
    const sheet = $("settingsSheet");
    const closeBtn = $("closeSettingsBtn");
    const backdrop = $("sheetBackdrop");
    if (!openBtn || !sheet) return;

    const closeSettings = () => {
      if (!sheet.classList.contains("active")) return;
      openBtn.setAttribute("aria-expanded", "false");
      exitModalA11y(sheet);
    };

    const openSettings = () => {
      if (typeof GoldAudio !== "undefined" && GoldAudio.haptic) GoldAudio.haptic(8);
      openBtn.setAttribute("aria-expanded", "true");
      enterModalA11y(sheet, openBtn, closeBtn);
    };

    sheet.addEventListener("keydown", e => trapSheetFocus(sheet, e));

    openBtn.addEventListener("click", () => {
      if (sheet.classList.contains("active")) closeSettings();
      else openSettings();
    });
    if (closeBtn) closeBtn.addEventListener("click", closeSettings);
    if (backdrop) backdrop.addEventListener("click", () => {
      if (isTopModalSheet(sheet)) closeSettings();
    });
    document.addEventListener("keydown", e => {
      if (e.key === "Escape" && isTopModalSheet(sheet)) closeSettings();
    });
    const chimeBtn = $("settingsChimeBtn");
    if (chimeBtn) {
      chimeBtn.addEventListener("click", () => {
        closeSettings();
        const badge = $("brandBadge");
        if (badge) badge.click();
      });
    }
    const refreshBtn = $("refreshPriceBtn");
    if (refreshBtn) {
      refreshBtn.addEventListener("click", () => closeSettings());
    }
    const masthead = $("masthead");
    if (masthead) {
      const onScroll = () => masthead.classList.toggle("is-scrolled", window.scrollY > 18);
      window.addEventListener("scroll", onScroll, { passive: true });
      onScroll();
    }

    // Native swipe-down-to-dismiss for all bottom sheets
    const bindSheetSwipe = (sheetId, onDismiss) => {
      const el = $(sheetId);
      if (!el) return;
      let startY = 0, dy = 0, dragging = false;
      el.addEventListener("pointerdown", e => {
        if (el.scrollTop > 0 || e.target.closest("input, select, button, .share-preview-frame")) return;
        startY = e.clientY; dy = 0; dragging = true;
        try { el.setPointerCapture(e.pointerId); } catch (_) {}
        el.classList.add("is-dragging");
      });
      el.addEventListener("pointermove", e => {
        if (!dragging) return;
        dy = Math.max(0, e.clientY - startY);
        el.style.transform = `translateY(${dy}px)`;
      });
      const finish = e => {
        if (!dragging) return;
        dragging = false;
        try { if (e && e.pointerId != null) el.releasePointerCapture(e.pointerId); } catch (_) {}
        el.classList.remove("is-dragging");
        el.style.transform = "";
        if (dy > 90 && typeof onDismiss === "function") onDismiss();
      };
      el.addEventListener("pointerup", finish);
      el.addEventListener("pointercancel", finish);
    };
    bindSheetSwipe("settingsSheet", closeSettings);
    bindSheetSwipe("alarmSheet", () => $("closeAlarmBtn")?.click());
    bindSheetSwipe("shareSheet", () => $("closeShareBtn")?.click());
  }

  // ==========================================================================
  // 10. CANVAS SHARE HANDLER (gesture-safe, zero silent auto-download)
  // ==========================================================================
  let activeSharePayload = null;

  function dataUrlToFile(dataUrl, filename) {
    const parts = String(dataUrl).split(",");
    if (parts.length < 2) return null;
    const mimeMatch = parts[0].match(/:(.*?);/);
    const mime = mimeMatch ? mimeMatch[1] : "image/png";
    const bin = atob(parts[1]);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new File([bytes], filename, { type: mime });
  }

  function closeShareSheet() {
    const sheet = $("shareSheet");
    const img = $("sharePreviewImg");
    activeSharePayload = null;
    if (img) img.removeAttribute("src");
    if (!sheet || !sheet.classList.contains("active")) return;
    exitModalA11y(sheet);
  }

  function openSharePreview(dataUrl, file, filename, title, shareText) {
    activeSharePayload = { dataUrl, file, filename, title, shareText };
    const sheet = $("shareSheet");
    const img = $("sharePreviewImg");
    const shareBtn = $("shareSheetShareBtn");
    if (!sheet || !img) {
      if (navigator.share) {
        const shareUrl = canonicalShareUrl();
        navigator.share(shareUrl ? { title, text: shareText, url: shareUrl } : { title, text: shareText }).catch(() => {});
      } else {
        showToast("Sharing isn’t supported in this browser");
      }
      return;
    }
    img.src = dataUrl;
    if (shareBtn) {
      shareBtn.textContent = (navigator.share) ? "Share" : "Copy Link";
    }
    enterModalA11y(sheet, document.activeElement, $("closeShareBtn"));
  }

  function initShareButtons() {
    const shareSnapshotBtn = $("shareSnapshotBtn");
    if (shareSnapshotBtn) {
      shareSnapshotBtn.onclick = () => {
        if (typeof GoldAudio !== "undefined" && GoldAudio.haptic) GoldAudio.haptic(15);
        if (typeof ShareCards !== "undefined" && state.live) {
          const spark = typeof getDailySeriesForRange === "function" ? getDailySeriesForRange("30") : [];
          const activeW = [1, 8, 10].includes(Number(state.heroWeight)) ? Number(state.heroWeight) : 8;
          const canvas = ShareCards.generateSnapshotCard({ ...state.live, sparkline: spark, weight: activeW, lang: state.language });
          if (!canvas) { showToast("A verified market rate is not available for sharing"); return; }
          const sovereignRate = Number(state.live.rate_8g) || Number(state.live.rate_22k) * 8;
          handleCanvasShare(canvas, "chennai-gold-snapshot.png", `Chennai 22K Gold: ₹${sovereignRate.toLocaleString("en-IN")} (1 Sov)`);
        }
      };
    }

    const closeBtn = $("closeShareBtn");
    const backdrop = $("sheetBackdrop");
    const shareActionBtn = $("shareSheetShareBtn");
    const saveActionBtn = $("shareSheetSaveBtn");

    if (closeBtn) closeBtn.addEventListener("click", closeShareSheet);
    const shareSheetEl = $("shareSheet");
    if (backdrop) backdrop.addEventListener("click", () => {
      if (shareSheetEl && isTopModalSheet(shareSheetEl)) closeShareSheet();
    });
    if (shareSheetEl) shareSheetEl.addEventListener("keydown", e => trapSheetFocus(shareSheetEl, e));
    document.addEventListener("keydown", e => {
      if (e.key === "Escape" && shareSheetEl && isTopModalSheet(shareSheetEl)) closeShareSheet();
    });

    if (shareActionBtn) {
      shareActionBtn.addEventListener("click", async () => {
        if (!activeSharePayload) return;
        const payloadRef = activeSharePayload;
        const { file, title, shareText } = payloadRef;
        if (navigator.share) {
          try {
            let canShareFiles = false;
            try { canShareFiles = !!(file && navigator.canShare && navigator.canShare({ files: [file] })); } catch (_) {}
            if (canShareFiles) {
              await navigator.share({ files: [file], title, text: shareText });
            } else {
              const shareUrl = canonicalShareUrl();
              await navigator.share(shareUrl ? { title, text: shareText, url: shareUrl } : { title, text: shareText });
            }
            if (activeSharePayload === payloadRef) closeShareSheet();
            return;
          } catch (e) {
            if (e && e.name === "AbortError") return;
          }
        }
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(shareText);
            showToast("Share text & link copied!");
            if (activeSharePayload === payloadRef) closeShareSheet();
            return;
          }
        } catch (_) {}
        showToast("Long-press the preview image to share");
      });
    }

    if (saveActionBtn) {
      saveActionBtn.addEventListener("click", () => {
        if (!activeSharePayload) return;
        downloadDataUrl(activeSharePayload.dataUrl, activeSharePayload.filename);
      });
    }
  }

  function handleCanvasShare(canvas, filename, title) {
    if (!canvas) return Promise.resolve();
    const shareUrl = canonicalShareUrl();
    const shareText = shareUrl ? `${title} · ${shareUrl}` : title;
    let dataUrl = "";
    let file = null;
    try {
      dataUrl = canvas.toDataURL("image/png");
      file = dataUrlToFile(dataUrl, filename);
    } catch (e) {
      showToast("Could not prepare share card");
      return Promise.resolve();
    }

    // Call navigator.share synchronously inside the tap gesture so Android Chrome
    // never drops transient user activation or silently falls back to downloading.
    let canShareFiles = false;
    try { canShareFiles = !!(file && navigator.share && navigator.canShare && navigator.canShare({ files: [file] })); } catch (_) {}
    if (canShareFiles) {
      try {
        return navigator.share({
          files: [file],
          title,
          text: shareText
        }).catch(err => {
          if (err && err.name === "AbortError") return;
          openSharePreview(dataUrl, file, filename, title, shareText);
        });
      } catch (err) {
        if (err && err.name === "AbortError") return Promise.resolve();
        openSharePreview(dataUrl, file, filename, title, shareText);
        return Promise.resolve();
      }
    }

    openSharePreview(dataUrl, file, filename, title, shareText);
    return Promise.resolve();
  }

  function downloadDataUrl(dataUrl, filename) {
    const a = document.createElement("a");
    a.download = filename;
    a.href = dataUrl;
    a.click();
    showToast("Image saved");
  }

  // ==========================================================================
  // INITIALIZATION
  // ==========================================================================
  window.addEventListener("error", event => {
    if (!event || !event.message) return;
    console.error("Unhandled app error:", event.error || event.message);
    showInlineError("Something went wrong. Tap refresh or reload if data looks stale.");
  });
  window.addEventListener("unhandledrejection", event => {
    console.error("Unhandled promise rejection:", event && event.reason);
  });

  window.addEventListener("DOMContentLoaded", () => {
    // Bind the primary navigation first, then isolate optional feature boot
    // failures so a calculator/chart issue cannot disable every tab and feed.
    const boot = (name, initializer) => {
      try { initializer(); return true; }
      catch (error) {
        console.error(`Gold app ${name} initialization failed:`, error);
        return false;
      }
    };
    if (boot("navigation", initNavigation)) document.documentElement.dataset.appReady = "true";
    boot("theme", initTheme);
    boot("hero weight switcher", initHeroWeightSwitcher);
    boot("language", initLanguage);
    boot("chart", initChartScrub);
    boot("date comparison", initCompareDates);
    boot("calculator", initCalculator);
    boot("calculator presets", initCalculatorPresets);
    boot("bill auditor", initBillAuditor);
    boot("old gold", initOldGoldMelt);
    boot("schemes", initSchemes);
    boot("portfolio", initPortfolio);
    boot("portfolio backup", initPortfolioBackup);
    boot("price watchdog", initTargetWatchdog);
    boot("sharing", initShareButtons);
    boot("settings sheet", initSettingsSheet);
    boot("home mobile UI", initHomeMobileUI);
    boot("weight slider", initWeightSlider);
    boot("subtabs", initSubTabs);
    boot("live refresh", initLiveRefresh);
    boot("price-dependent placeholder state", () => {
      calculate();
      auditJewellerBill();
      calculateOldGoldMelt();
      calculateGoldSchemeVsSip();
      renderPortfolio();
      renderHomeChart();
      updateHomeGlance();
    });

    // Au Coin chime on brand badge tap
    const brandBadge = $("brandBadge");
    if (brandBadge) {
      brandBadge.onclick = () => {
        if (typeof GoldAudio !== "undefined" && GoldAudio.playCoinChime) {
          GoldAudio.haptic(15);
          GoldAudio.playCoinChime(0.9);
          showToast("Acoustic 22K Sovereign Physical Strike (5420Hz)");
        }
      };
    }

    boot("market data", () => { void loadMarketData(); });
  });

  // ==========================================================================
  // MOBILE-FIRST HOME CHART STAGE, SMART GLANCE & CALC SLIDER
  // ==========================================================================
  let homeChartRange = "30";
  let homeChartScrubIdx = -1;

  function getDailySeriesForRange(range) {
    const raw = Array.isArray(state.history) ? state.history : [];
    const byDate = new Map();
    for (const row of raw) {
      const d = String(row && row.date || "").slice(0, 10);
      const r = Number(row && row.rate_22k);
      if (!d || !isValidGoldRate(r)) continue;
      const prev = byDate.get(d);
      if (!prev || compareDayRows(row, prev) >= 0) {
        byDate.set(d, { date: d, rate: r, time: row.time || "", session: row.session || "" });
      }
    }
    const all = Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
    if (!all.length) return [];
    if (range === "all") return all;
    const days = Number(range) || 30;
    return all.slice(-Math.max(2, days));
  }

  function renderHomeChart() {
    const wrap = $("homeChartSvgWrap");
    const lblEl = $("homeChartLabel");
    const deltaEl = $("homeChartDelta");
    const lowEl = $("homeChartLow");
    const highEl = $("homeChartHigh");
    if (!wrap) return;

    const pts = getDailySeriesForRange(homeChartRange);
    if (pts.length < 2) {
      if (deltaEl) deltaEl.textContent = "Loading…";
      return;
    }

    const rates = pts.map(p => p.rate);
    const min = Math.min(...rates);
    const max = Math.max(...rates);
    const span = Math.max(1, max - min);
    const W = 400, H = 118, padX = 10, padY = 14;
    const coords = pts.map((p, i) => [
      padX + (i / (pts.length - 1)) * (W - padX * 2),
      padY + (1 - (p.rate - min) / span) * (H - padY * 2)
    ]);
    const smoothLine = (arr) => {
      if (arr.length < 2) return "";
      let d = `M ${arr[0][0].toFixed(1)},${arr[0][1].toFixed(1)}`;
      for (let i = 0; i < arr.length - 1; i++) {
        const p0 = arr[Math.max(0, i - 1)];
        const p1 = arr[i];
        const p2 = arr[i + 1];
        const p3 = arr[Math.min(arr.length - 1, i + 2)];
        const cp1x = p1[0] + (p2[0] - p0[0]) / 6;
        const cp1y = p1[1] + (p2[1] - p0[1]) / 6;
        const cp2x = p2[0] - (p3[0] - p1[0]) / 6;
        const cp2y = p2[1] - (p3[1] - p1[1]) / 6;
        d += ` C ${cp1x.toFixed(1)},${cp1y.toFixed(1)} ${cp2x.toFixed(1)},${cp2y.toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
      }
      return d;
    };
    const linePath = (typeof QuantRisk !== "undefined" && typeof QuantRisk.drawMonotoneSvgPath === "function")
      ? QuantRisk.drawMonotoneSvgPath(coords.map(c => ({ x: c[0], y: c[1] })), 1)
      : smoothLine(coords);
    const areaPath = `${linePath} L${coords[coords.length - 1][0].toFixed(1)},${H} L${coords[0][0].toFixed(1)},${H} Z`;
    const isLight = document.documentElement.getAttribute("data-theme") === "light";
    const mood = state.mood || "mood-flat";
    const strokeMap = isLight
      ? { "mood-up": "#047857", "mood-flat": "#9a6700", "mood-down": "#be123c" }
      : { "mood-up": "#34d399", "mood-flat": "#eab954", "mood-down": "#fb7185" };
    const stroke = strokeMap[mood] || (isLight ? "#9a6700" : "#eab954");
    const fmtCompact = (n) => {
      const r = Math.round(Number(n) || 0);
      return (r < 0 ? "-₹" : "₹") + Math.abs(r).toLocaleString("en-IN");
    };
    const idx = (homeChartScrubIdx >= 0 && homeChartScrubIdx < pts.length) ? homeChartScrubIdx : pts.length - 1;
    const focus = coords[idx];
    const rLabel = homeChartRange === "all" ? "ALL" : (homeChartRange === "365" ? "1Y" : `${homeChartRange}D`);

    const startRate = pts[0].rate;
    const curRate = pts[idx].rate;
    const diff = curRate - startRate;
    const pct = ((diff / startRate) * 100).toFixed(1);
    if (lblEl) {
      lblEl.textContent = homeChartScrubIdx >= 0
        ? `${dateText(pts[idx].date)} · Inspecting`
        : `${rLabel} Trend · Drag to inspect`;
    }
    if (deltaEl) {
      const sign = diff >= 0 ? "+" : "";
      deltaEl.innerHTML = homeChartScrubIdx >= 0
        ? `${fmtCompact(curRate)} <span class="lg-pct">${diff >= 0 ? "+" : ""}${pct}%</span>`
        : `${sign}${fmtCompact(diff)} <span class="lg-pct">${diff >= 0 ? "+" : ""}${pct}%</span>`;
    }
    if (lowEl) lowEl.textContent = `Low ${fmtCompact(min)}`;
    if (highEl) highEl.textContent = `High ${fmtCompact(max)}`;

    wrap.innerHTML = `
      <svg id="homeTrendSvg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="22K gold ${rLabel} trend">
        <defs>
          <linearGradient id="homeChartGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${stroke}" stop-opacity="${isLight ? "0.22" : "0.32"}"/>
            <stop offset="100%" stop-color="${stroke}" stop-opacity="0"/>
          </linearGradient>
        </defs>
        <path d="${areaPath}" fill="url(#homeChartGrad)"/>
        <path d="${linePath}" fill="none" stroke="${stroke}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
        <line id="homeScrubLine" x1="${focus[0].toFixed(1)}" y1="6" x2="${focus[0].toFixed(1)}" y2="${H - 4}" stroke="${stroke}" stroke-dasharray="3 3" opacity="${homeChartScrubIdx >= 0 ? "0.55" : "0"}"/>
        <circle id="homeScrubHalo" cx="${focus[0].toFixed(1)}" cy="${focus[1].toFixed(1)}" r="8" fill="${stroke}" opacity="0.26"/>
        <circle id="homeScrubDot" cx="${focus[0].toFixed(1)}" cy="${focus[1].toFixed(1)}" r="4" fill="#ffffff" stroke="${stroke}" stroke-width="2.4"/>
      </svg>
    `;

    const svg = $("homeTrendSvg");
    const sLine = $("homeScrubLine");
    const sHalo = $("homeScrubHalo");
    const sDot = $("homeScrubDot");
    const updateScrubVisual = (nextIdx) => {
      const i = nextIdx >= 0 ? nextIdx : pts.length - 1;
      const pt = coords[i];
      if (sLine) {
        sLine.setAttribute("x1", pt[0].toFixed(1));
        sLine.setAttribute("x2", pt[0].toFixed(1));
        sLine.setAttribute("opacity", nextIdx >= 0 ? "0.55" : "0");
      }
      if (sHalo) {
        sHalo.setAttribute("cx", pt[0].toFixed(1));
        sHalo.setAttribute("cy", pt[1].toFixed(1));
      }
      if (sDot) {
        sDot.setAttribute("cx", pt[0].toFixed(1));
        sDot.setAttribute("cy", pt[1].toFixed(1));
      }
      const d = pts[i].rate - startRate;
      const p = ((d / startRate) * 100).toFixed(1);
      if (lblEl) {
        lblEl.textContent = nextIdx >= 0
          ? `${dateText(pts[i].date)} · Inspecting`
          : `${rLabel} Trend · Drag to inspect`;
      }
      if (deltaEl) {
        const s = d >= 0 ? "+" : "";
        deltaEl.innerHTML = nextIdx >= 0
          ? `${fmtCompact(pts[i].rate)} <span class="lg-pct">${d >= 0 ? "+" : ""}${p}%</span>`
          : `${s}${fmtCompact(d)} <span class="lg-pct">${d >= 0 ? "+" : ""}${p}%</span>`;
      }
    };

    if (svg) {
      const scrub = (ev) => {
        const rect = svg.getBoundingClientRect();
        if (!rect.width) return;
        const pctX = Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width));
        const nextIdx = Math.round(pctX * (pts.length - 1));
        if (nextIdx !== homeChartScrubIdx) {
          homeChartScrubIdx = nextIdx;
          updateScrubVisual(nextIdx);
        }
      };
      const onDown = (ev) => {
        try { svg.setPointerCapture(ev.pointerId); } catch (_) {}
        scrub(ev);
      };
      const end = (ev) => {
        try { if (ev && ev.pointerId != null) svg.releasePointerCapture(ev.pointerId); } catch (_) {}
        if (homeChartScrubIdx !== -1) {
          homeChartScrubIdx = -1;
          updateScrubVisual(-1);
        }
      };
      svg.addEventListener("pointerdown", onDown);
      svg.addEventListener("pointermove", scrub);
      svg.addEventListener("pointerup", end);
      svg.addEventListener("pointerleave", end);
      svg.addEventListener("pointercancel", end);
    }
  }

  function updateHomeGlance() {
    const rate = currentMarketRate();
    const billEl = $("homeQuickBill");
    if (billEl && rate) {
      const fair8 = Math.round((rate * 8 * 1.08 + 45) * 1.03);
      billEl.textContent = "₹" + fair8.toLocaleString("en-IN");
    }
    const sigEl = $("homeBuySignal");
    const subEl = $("homeBuySub");
    const badge = $("actionDecisionBadge");
    if (sigEl && badge && badge.textContent) {
      const txt = badge.textContent.trim();
      sigEl.textContent = txt.length > 18 ? txt.replace("ON DIP", "DIP").slice(0, 18) : txt;
      sigEl.style.color = badge.classList.contains("up")
        ? "var(--good)"
        : badge.classList.contains("down")
          ? "var(--bad)"
          : "var(--ink)";
    }
    const rsi = $("rsiVal");
    if (subEl && rsi && rsi.textContent) {
      subEl.textContent = `RSI ${rsi.textContent.trim()} · Details →`;
    }
  }

  function initHomeMobileUI() {
    const rangeBtns = document.querySelectorAll(".lg-range-btn[data-home-range]");
    rangeBtns.forEach(btn => {
      btn.addEventListener("click", () => {
        homeChartRange = btn.getAttribute("data-home-range") || "30";
        homeChartScrubIdx = -1;
        rangeBtns.forEach(b => b.classList.toggle("active", b === btn));
        renderHomeChart();
      });
    });

    document.querySelectorAll("[data-jump-tab]").forEach(btn => {
      btn.addEventListener("click", () => {
        const t = btn.getAttribute("data-jump-tab");
        const sub = btn.getAttribute("data-jump-subtab");
        const navBtn = document.querySelector(`.tab-btn[data-tab="${t}"]`);
        if (navBtn) navBtn.click();
        if (sub) {
          setTimeout(() => {
            const subBtn = document.querySelector(`[data-subtab-target="${sub}"]`);
            if (subBtn) subBtn.click();
          }, 50);
        }
      });
    });
    document.querySelectorAll("[data-open-action]").forEach(btn => {
      btn.addEventListener("click", () => {
        const act = btn.getAttribute("data-open-action");
        if (act === "alarm" && $("openAlarmBtn")) $("openAlarmBtn").click();
        if (act === "share" && $("shareSnapshotBtn")) $("shareSnapshotBtn").click();
      });
    });
  }

  function initWeightSlider() {
    const slider = $("weightSlider");
    const valEl = $("weightSliderVal");
    const weightInput = $("weight");
    const sliderWrap = $("weightSliderWrap");
    if (!slider || !weightInput) return;

    const syncLabel = (v) => {
      if (valEl) valEl.textContent = `${Number(v)} g`;
    };
    syncLabel(weightInput.value || slider.value);

    slider.addEventListener("input", () => {
      weightInput.value = slider.value;
      syncLabel(slider.value);
      weightInput.dispatchEvent(new Event("input", { bubbles: true }));
    });
    weightInput.addEventListener("input", () => {
      const n = Number(weightInput.value);
      if (Number.isFinite(n) && n >= 1 && n <= 40) slider.value = String(n);
      syncLabel(weightInput.value || 0);
    });
    document.querySelectorAll("#weightChips .chip").forEach(chip => {
      chip.addEventListener("click", () => {
        const v = Number(chip.getAttribute("data-val"));
        if (Number.isFinite(v) && v >= 1 && v <= 40) {
          slider.value = String(v);
          syncLabel(v);
        }
      });
    });
    document.querySelectorAll(".calc-mode-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        if (sliderWrap) sliderWrap.style.display = btn.getAttribute("data-mode") === "grams" ? "none" : "";
      });
    });
  }

  function initSubTabs() {
    document.querySelectorAll(".subtabs[data-subtab-group]").forEach(bar => {
      const group = bar.getAttribute("data-subtab-group");
      const btns = bar.querySelectorAll(".subtab-btn[data-subtab-target]");
      const panes = document.querySelectorAll(`.subpane[data-subpane-group="${group}"]`);
      const btnList = Array.from(btns);
      const activate = (targetId, { focusTab = false } = {}) => {
        btnList.forEach(b => {
          const isMatch = b.getAttribute("data-subtab-target") === targetId;
          b.classList.toggle("active", isMatch);
          b.setAttribute("aria-selected", isMatch ? "true" : "false");
          b.setAttribute("tabindex", isMatch ? "0" : "-1");
          if (isMatch && focusTab) b.focus();
        });
        panes.forEach(p => {
          p.classList.toggle("active", p.id === targetId);
        });
        if (targetId === "analyticsPaneChart") {
          setTimeout(renderInteractiveChart, 30);
        }
        if (group === "calc") {
          const band = document.querySelector("#view-calc .hero-band");
          if (band) band.classList.toggle("calc-hero-compact", targetId !== "calcPaneEstimate");
        }
      };
      btnList.forEach((btn, idx) => {
        btn.setAttribute("tabindex", btn.classList.contains("active") ? "0" : "-1");
        btn.addEventListener("click", () => {
          if (typeof GoldAudio !== "undefined" && GoldAudio.haptic) GoldAudio.haptic(8);
          activate(btn.getAttribute("data-subtab-target"));
          window.scrollTo({ top: 0, behavior: "smooth" });
        });
        btn.addEventListener("keydown", e => {
          let nextIdx = null;
          if (e.key === "ArrowRight") nextIdx = (idx + 1) % btnList.length;
          else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + btnList.length) % btnList.length;
          else if (e.key === "Home") nextIdx = 0;
          else if (e.key === "End") nextIdx = btnList.length - 1;
          if (nextIdx !== null) {
            e.preventDefault();
            activate(btnList[nextIdx].getAttribute("data-subtab-target"), { focusTab: true });
          }
        });
      });
    });

    const jumpBtn = $("jumpToReceiptBtn");
    const receiptCard = $("receiptCard");
    if (jumpBtn && receiptCard) {
      jumpBtn.addEventListener("click", () => {
        receiptCard.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
  }

})();
