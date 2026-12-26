/**
 * ============================================================================
 * CHENNAI 22K GOLD NEXT: v51 LIVE MARKET MOOD SHARE CARDS
 * Mood-reactive high-DPI cards (Up / Flat / Down × Dark / Light) matching the
 * Plus Jakarta Sans + Noto Sans Tamil + Inter atmospheric design system.
 * ============================================================================
 */

(function(root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ShareCards = factory();
  }
})(typeof self !== "undefined" ? self : this, function() {
  "use strict";

  const FONT_DISPLAY = "'Plus Jakarta Sans', 'Noto Sans Tamil', 'Inter', system-ui, -apple-system, sans-serif";
  const FONT_UI = "'Inter', 'Noto Sans Tamil', 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif";

  const LABELS = {
    en: {
      brandSnap: "Chennai 22K",
      brandSubSnap: "916",
      latestFix: "Latest fix",
      latestFixTitle: "Latest Fix",
      trend30: "30-Day Trend",
      hero1g: "1g · 22K Hallmark",
      hero8g: "1 Sovereign · 8g Hallmark",
      hero10g: "10g · 22K Hallmark",
      unchanged: "Unchanged",
      billPrefix: "8g Est. Bill",
      p24: "24K PURE",
      p24Sub: "99.9% bullion",
      p22: "22K HALLMARK",
      p22Sub: "916 standard",
      p18: "18K STUDDED",
      p18Sub: "750 jewellery",
      perG: "per g",
      snapFooter: "Official MJDMA Benchmark · Chennai",
      salem: "Salem",
      coimbatore: "Coimbatore",
      madurai: "Madurai",
      trichy: "Trichy",
      recTitleValue: "Purchase Quotation",
      recTitleGrams: "Budget Estimate",
      recSub: "Chennai 22K",
      heroValue: "Net Payable Estimate",
      heroGrams: "Estimated Weight",
      sumValue: "Total Payable",
      sumGrams: "Fits Budget",
      vaWord: "VA",
      liveMjdma: "Live MJDMA rate",
      baseGold: "Base 22K Gold",
      makingPrefix: "Making Charges",
      gstWord: "GST",
      hallmarkFee: "Hallmarking Fee",
      oldGoldCredit: "Old Gold Exchange Credit",
      recFooter: "Chennai 22K · Itemized Estimate"
    },
    ta: {
      brandSnap: "சென்னை 22K",
      brandSubSnap: "916",
      latestFix: "சமீபத்திய விலை",
      latestFixTitle: "சமீபத்திய விலை",
      trend30: "30 நாள் போக்கு",
      hero1g: "1 கிராம் · 22K ஹால்மார்க்",
      hero8g: "1 சவரன் · 8 கிராம் ஹால்மார்க்",
      hero10g: "10 கிராம் · 22K ஹால்மார்க்",
      unchanged: "மாற்றமில்லை",
      billPrefix: "8g மதிப்பு",
      p24: "24K தூய தங்கம்",
      p24Sub: "99.9% சுத்தத் தங்கம்",
      p22: "22K ஹால்மார்க்",
      p22Sub: "916 தரம்",
      p18: "18K கல் நகை",
      p18Sub: "750 நகை",
      perG: "கிராமுக்கு",
      snapFooter: "அதிகாரப்பூர்வ MJDMA விலை · சென்னை",
      salem: "சேலம்",
      coimbatore: "கோயம்புத்தூர்",
      madurai: "மதுரை",
      trichy: "திருச்சி",
      recTitleValue: "கொள்முதல் மதிப்பீடு",
      recTitleGrams: "பட்ஜெட் மதிப்பீடு",
      recSub: "சென்னை 22K",
      heroValue: "செலுத்த வேண்டிய தொகை",
      heroGrams: "மதிப்பிடப்பட்ட எடை",
      sumValue: "மொத்த தொகை",
      sumGrams: "பட்ஜெட்டிற்குள்",
      vaWord: "செய்கூலி",
      liveMjdma: "நேரடி MJDMA விலை",
      baseGold: "22K தங்க மதிப்பு",
      makingPrefix: "செய்கூலி",
      gstWord: "GST",
      hallmarkFee: "ஹால்மார்க் கட்டணம்",
      oldGoldCredit: "பழைய தங்க கழிவு",
      recFooter: "சென்னை 22K · பில் விவர மதிப்பீடு"
    }
  };

  function roundRect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function sanitizeText(str, maxLen) {
    if (str == null) return "";
    const cleaned = String(str).replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, " ").replace(/\s+/g, " ").trim();
    return maxLen ? cleaned.slice(0, maxLen) : cleaned;
  }

  function formatCompact(n) {
    const val = Math.round(Number(n) || 0);
    return (val < 0 ? "-₹" : "₹") + Math.abs(val).toLocaleString("en-IN");
  }

  function cleanRupee(str, fallback = "₹0") {
    const s = sanitizeText(str, 64);
    if (!s) return fallback;
    return s.replace(/₹\s+/g, "₹").trim() || fallback;
  }

  function formatMoneyOrRupee(val, fallback) {
    if (val === undefined || val === null || val === "") return fallback;
    if (typeof val === "number") {
      return Number.isFinite(val) ? formatCompact(val) : fallback;
    }
    const cleaned = cleanRupee(val, "");
    if (!cleaned) return fallback;
    if (/^-?\d[\d,]*(\.\d+)?$/.test(cleaned)) {
      return formatCompact(Number(cleaned.replace(/,/g, "")));
    }
    return cleaned;
  }

  function cleanCredit(val) {
    if (val === undefined || val === null || val === "") return "";
    if (typeof val === "number") {
      if (!Number.isFinite(val) || val === 0) return "";
      return `-${formatCompact(Math.abs(val))}`;
    }
    const raw = sanitizeText(val, 64);
    if (!raw) return "";
    const stripped = raw.replace(/^[\s\-–−]+/, "").trim();
    if (!stripped) return "";
    const normalized = cleanRupee(stripped, "");
    if (!normalized) return "";
    if (/^\d[\d,]*(\.\d+)?$/.test(normalized)) {
      const amt = Number(normalized.replace(/,/g, ""));
      if (!Number.isFinite(amt) || amt === 0) return "";
      return `-${formatCompact(amt)}`;
    }
    return `-${normalized}`;
  }

  function formatPct(val, fallback) {
    if (val === undefined || val === null || String(val).trim() === "") return String(fallback);
    const num = Number(val);
    if (!Number.isFinite(num) || num < 0) return String(fallback);
    return String(Math.round(num * 100) / 100);
  }

  function fmtDatePill(d, fallbackText) {
    const s = sanitizeText(d, 40);
    if (!s) return fallbackText;
    const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return s;
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const mo = months[Number(m[2]) - 1] || m[2];
    return `${Number(m[3])} ${mo} ${m[1]}`;
  }

  function fitFont(ctx, text, weight, maxPx, minPx, family, maxWidth) {
    let size = maxPx;
    ctx.font = `${weight} ${size}px ${family}`;
    if (!Number.isFinite(maxWidth) || maxWidth <= 0) return size;
    while (size > minPx && ctx.measureText(text).width > maxWidth) {
      size = Math.max(minPx, size - 1);
      ctx.font = `${weight} ${size}px ${family}`;
    }
    return size;
  }

  function truncateText(ctx, text, maxWidth) {
    const s = String(text || "");
    if (!Number.isFinite(maxWidth) || maxWidth <= 0) return "";
    if (ctx.measureText(s).width <= maxWidth) return s;
    const ell = "…";
    let out = s;
    while (out.length > 0 && ctx.measureText(out + ell).width > maxWidth) {
      out = out.slice(0, -1);
    }
    return out ? out.trimEnd() + ell : ell;
  }

  function getActiveLang(langHint) {
    if (langHint === "ta" || langHint === "en") return langHint;
    if (typeof document !== "undefined" && document.documentElement) {
      const docLang = (
        document.documentElement.lang ||
        (document.documentElement.getAttribute && document.documentElement.getAttribute("lang")) ||
        ""
      ).toLowerCase();
      if (docLang.startsWith("ta")) return "ta";
    }
    return "en";
  }

  function getActiveTheme() {
    if (typeof document === "undefined") return "dark";
    const attr = (document.documentElement && document.documentElement.getAttribute && document.documentElement.getAttribute("data-theme") || "").toLowerCase();
    const saved = (typeof localStorage !== "undefined" && localStorage && localStorage.getItem ? localStorage.getItem("gold_theme_next") || "" : "").toLowerCase();
    if (attr === "light") return "light";
    if (attr === "oled" || attr === "dark") return "dark";
    return saved === "light" ? "light" : "dark";
  }

  function getActiveMood(changeHint) {
    if (Number.isFinite(Number(changeHint)) && Number(changeHint) !== 0) {
      return Number(changeHint) > 0 ? "up" : "down";
    }
    if (typeof document !== "undefined" && document.documentElement && document.documentElement.classList) {
      const cl = document.documentElement.classList;
      if (cl.contains("mood-up")) return "up";
      if (cl.contains("mood-down")) return "down";
      if (cl.contains("mood-flat")) return "flat";
    }
    return "flat";
  }

  function getMoodPalette(mood, isLight) {
    const palettes = {
      dark: {
        up: {
          bgTop: "#072922", bgMid: "#091d1a", bgBot: "#050a09",
          orb: "rgba(16, 185, 129, 0.34)",
          accent: "#34d399", accentSoft: "rgba(52, 211, 153, 0.16)", accentBorder: "rgba(52, 211, 153, 0.42)",
          ink: "#f0fdf9", inkSub: "rgba(236, 253, 245, 0.72)", inkMuted: "rgba(209, 250, 229, 0.56)",
          card: "rgba(255, 255, 255, 0.06)", cardBorder: "rgba(255, 255, 255, 0.10)",
          pillBg: "rgba(255, 255, 255, 0.09)", hair: "rgba(255, 255, 255, 0.09)",
          good: "#34d399", bad: "#fb7185"
        },
        flat: {
          bgTop: "#1b1f27", bgMid: "#12151c", bgBot: "#090b10",
          orb: "rgba(234, 185, 84, 0.28)",
          accent: "#eab954", accentSoft: "rgba(234, 185, 84, 0.16)", accentBorder: "rgba(234, 185, 84, 0.42)",
          ink: "#f8fafc", inkSub: "rgba(241, 245, 249, 0.72)", inkMuted: "rgba(226, 232, 240, 0.56)",
          card: "rgba(255, 255, 255, 0.06)", cardBorder: "rgba(255, 255, 255, 0.10)",
          pillBg: "rgba(255, 255, 255, 0.09)", hair: "rgba(255, 255, 255, 0.09)",
          good: "#34d399", bad: "#fb7185"
        },
        down: {
          bgTop: "#2d1419", bgMid: "#1d0e12", bgBot: "#0b0507",
          orb: "rgba(244, 63, 94, 0.30)",
          accent: "#fb7185", accentSoft: "rgba(251, 113, 133, 0.17)", accentBorder: "rgba(251, 113, 133, 0.44)",
          ink: "#fff1f2", inkSub: "rgba(255, 228, 230, 0.72)", inkMuted: "rgba(254, 205, 211, 0.56)",
          card: "rgba(255, 255, 255, 0.06)", cardBorder: "rgba(255, 255, 255, 0.10)",
          pillBg: "rgba(255, 255, 255, 0.09)", hair: "rgba(255, 255, 255, 0.09)",
          good: "#34d399", bad: "#fb7185"
        }
      },
      light: {
        up: {
          bgTop: "#d1f2e6", bgMid: "#ebf9f3", bgBot: "#f8fcfa",
          orb: "rgba(16, 185, 129, 0.24)",
          accent: "#047857", accentSoft: "rgba(4, 120, 87, 0.12)", accentBorder: "rgba(4, 120, 87, 0.32)",
          ink: "#052e23", inkSub: "rgba(5, 46, 35, 0.70)", inkMuted: "rgba(5, 46, 35, 0.52)",
          card: "rgba(255, 255, 255, 0.80)", cardBorder: "rgba(5, 46, 35, 0.08)",
          pillBg: "rgba(5, 46, 35, 0.07)", hair: "rgba(5, 46, 35, 0.08)",
          good: "#047857", bad: "#be123c"
        },
        flat: {
          bgTop: "#eef0f4", bgMid: "#f5f6f9", bgBot: "#fbfcfd",
          orb: "rgba(217, 158, 43, 0.18)",
          accent: "#9a6700", accentSoft: "rgba(154, 103, 0, 0.12)", accentBorder: "rgba(154, 103, 0, 0.32)",
          ink: "#0f172a", inkSub: "rgba(15, 23, 42, 0.68)", inkMuted: "rgba(15, 23, 42, 0.50)",
          card: "rgba(255, 255, 255, 0.86)", cardBorder: "rgba(15, 23, 42, 0.08)",
          pillBg: "rgba(15, 23, 42, 0.065)", hair: "rgba(15, 23, 42, 0.08)",
          good: "#047857", bad: "#be123c"
        },
        down: {
          bgTop: "#fce0e5", bgMid: "#fff0f2", bgBot: "#fffafb",
          orb: "rgba(244, 63, 94, 0.22)",
          accent: "#be123c", accentSoft: "rgba(190, 18, 60, 0.12)", accentBorder: "rgba(190, 18, 60, 0.32)",
          ink: "#350c17", inkSub: "rgba(53, 12, 23, 0.70)", inkMuted: "rgba(53, 12, 23, 0.52)",
          card: "rgba(255, 255, 255, 0.82)", cardBorder: "rgba(53, 12, 23, 0.08)",
          pillBg: "rgba(53, 12, 23, 0.07)", hair: "rgba(53, 12, 23, 0.08)",
          good: "#047857", bad: "#be123c"
        }
      }
    };
    const mode = isLight ? "light" : "dark";
    return palettes[mode][mood] || palettes[mode].flat;
  }

  function paintMoodBackdrop(ctx, W, H, p) {
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, p.bgTop);
    bg.addColorStop(0.52, p.bgMid);
    bg.addColorStop(1, p.bgBot);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Ambient glow orb (top-right atmosphere)
    const orb = ctx.createRadialGradient(W * 0.84, H * 0.08, 12, W * 0.84, H * 0.08, W * 0.56);
    orb.addColorStop(0, p.orb);
    orb.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = orb;
    ctx.fillRect(0, 0, W, H);

    // Subtle frosted outer hairline
    ctx.strokeStyle = p.cardBorder;
    ctx.lineWidth = 1.5;
    roundRect(ctx, 14, 14, W - 28, H - 28, 28);
    ctx.stroke();
  }

  function paintBrandHeader(ctx, W, p, titleText, subText, pillText) {
    const safeTitle = sanitizeText(titleText, 64);
    const safeSub = sanitizeText(subText, 40);
    const safePill = sanitizeText(pillText, 64);

    // Glowing mood dot (drawn via roundRect circle for mock-canvas compatibility)
    ctx.fillStyle = p.accentSoft;
    roundRect(ctx, 38, 37, 22, 22, 11);
    ctx.fill();
    ctx.fillStyle = p.accent;
    roundRect(ctx, 43, 42, 12, 12, 6);
    ctx.fill();

    let pillX = W - 38;
    if (safePill) {
      const maxPillW = Math.round(W * 0.42);
      fitFont(ctx, safePill, 600, 12, 10, FONT_UI, maxPillW - 24);
      const measuredPill = ctx.measureText(safePill).width + 26;
      const pillW = Math.min(maxPillW, measuredPill);
      pillX = W - 38 - pillW;

      ctx.fillStyle = p.pillBg;
      roundRect(ctx, pillX, 33, pillW, 30, 15);
      ctx.fill();
      ctx.strokeStyle = p.cardBorder;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = p.inkSub;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const pillTextMaxW = pillW - 18;
      ctx.fillText(safePill, pillX + pillW / 2, 48, pillTextMaxW);
    }

    const leftX = 70;
    const rightLimit = safePill ? pillX - 16 : W - 38;
    const availW = Math.max(80, rightLimit - leftX);
    const titleMaxW = safeSub ? Math.max(80, Math.min(availW * 0.72, availW - 56)) : availW;

    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillStyle = p.ink;
    fitFont(ctx, safeTitle, 700, 20, 14, FONT_DISPLAY, titleMaxW);
    const drawnTitleW = Math.min(titleMaxW, ctx.measureText(safeTitle).width);
    ctx.fillText(safeTitle, leftX, 48, titleMaxW);

    if (safeSub) {
      const subX = leftX + drawnTitleW + 10;
      const subMaxW = rightLimit - subX;
      if (subMaxW >= 24) {
        ctx.fillStyle = p.inkMuted;
        fitFont(ctx, safeSub, 600, 13, 10.5, FONT_UI, subMaxW);
        const subToDraw = ctx.measureText(safeSub).width > subMaxW * 1.25
          ? truncateText(ctx, safeSub, subMaxW)
          : safeSub;
        ctx.fillText(subToDraw, subX, 49, subMaxW);
      }
    }

    // Reset baseline so callers never inherit state from header
    ctx.textBaseline = "alphabetic";
  }

  function drawSmoothSparkline(ctx, values, x, y, w, h, strokeColor, fillTopColor) {
    if (!Array.isArray(values) || values.length < 2) return;
    const nums = values
      .map(v => Number(v && typeof v === "object" ? v.rate : v))
      .filter(n => Number.isFinite(n) && n > 0);
    if (nums.length < 2) return;

    const min = Math.min(...nums);
    const max = Math.max(...nums);
    const isFlat = Math.abs(max - min) < 1e-9;
    const n = nums.length;
    const pts = nums.map((val, i) => [
      x + (i / (n - 1)) * w,
      isFlat ? y + h / 2 : y + (1 - (val - min) / (max - min)) * h
    ]);

    // Fritsch-Carlson monotone cubic Hermite interpolation (no overshoot, plain lineTo for mock canvas)
    const dx = w / (n - 1);
    const d = [];
    for (let i = 0; i < n - 1; i++) {
      d.push((pts[i + 1][1] - pts[i][1]) / dx);
    }
    const m = new Array(n).fill(0);
    if (n === 2) {
      m[0] = d[0];
      m[1] = d[0];
    } else {
      m[0] = d[0];
      m[n - 1] = d[n - 2];
      for (let i = 1; i < n - 1; i++) {
        if (d[i - 1] * d[i] <= 0) {
          m[i] = 0;
        } else {
          m[i] = (d[i - 1] + d[i]) / 2;
        }
      }
      for (let i = 0; i < n - 1; i++) {
        if (Math.abs(d[i]) < 1e-12) {
          m[i] = 0;
          m[i + 1] = 0;
        } else {
          const a = m[i] / d[i];
          const b = m[i + 1] / d[i];
          const s = a * a + b * b;
          if (s > 9) {
            const tau = 3 / Math.sqrt(s);
            m[i] = tau * a * d[i];
            m[i + 1] = tau * b * d[i];
          }
        }
      }
    }

    const dense = [];
    const steps = 6;
    for (let i = 0; i < n - 1; i++) {
      const x0 = pts[i][0];
      const y0 = pts[i][1];
      const y1 = pts[i + 1][1];
      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        const t2 = t * t;
        const t3 = t2 * t;
        const h00 = 2 * t3 - 3 * t2 + 1;
        const h10 = t3 - 2 * t2 + t;
        const h01 = -2 * t3 + 3 * t2;
        const h11 = t3 - t2;
        const px = x0 + t * dx;
        const rawPy = h00 * y0 + h10 * dx * m[i] + h01 * y1 + h11 * dx * m[i + 1];
        const py = Math.max(y, Math.min(y + h, rawPy));
        dense.push([px, py]);
      }
    }
    dense.push(pts[n - 1]);

    // Soft vertical area fill
    const areaGrad = ctx.createLinearGradient(0, y, 0, y + h + 18);
    areaGrad.addColorStop(0, fillTopColor);
    areaGrad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.beginPath();
    ctx.moveTo(dense[0][0], dense[0][1]);
    for (let i = 1; i < dense.length; i++) ctx.lineTo(dense[i][0], dense[i][1]);
    ctx.lineTo(dense[dense.length - 1][0], y + h + 16);
    ctx.lineTo(dense[0][0], y + h + 16);
    ctx.closePath();
    ctx.fillStyle = areaGrad;
    ctx.fill();

    // Smooth curve stroke with rounded caps and joins
    ctx.beginPath();
    ctx.moveTo(dense[0][0], dense[0][1]);
    for (let i = 1; i < dense.length; i++) ctx.lineTo(dense[i][0], dense[i][1]);
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.stroke();
    ctx.lineCap = "butt";
    ctx.lineJoin = "miter";

    // Glowing end dot
    const last = dense[dense.length - 1];
    ctx.fillStyle = fillTopColor;
    roundRect(ctx, last[0] - 9, last[1] - 9, 18, 18, 9);
    ctx.fill();
    ctx.fillStyle = strokeColor;
    roundRect(ctx, last[0] - 5, last[1] - 5, 10, 10, 5);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    roundRect(ctx, last[0] - 2.5, last[1] - 2.5, 5, 5, 2.5);
    ctx.fill();
  }

  function resolveRegionalCities(marketData, r22, t) {
    const rp = marketData.submarket_spreads && marketData.submarket_spreads.regional_parity;
    const specs = [
      { key: "salem", label: t.salem, fallbackOffset: -10 },
      { key: "coimbatore", label: t.coimbatore, fallbackOffset: -15 },
      { key: "madurai", label: t.madurai, fallbackOffset: 15 },
      { key: "trichy", label: t.trichy, fallbackOffset: -5 }
    ];
    return specs.map(spec => {
      const entry = rp && typeof rp === "object" ? rp[spec.key] : null;
      let rate;
      if (entry && Number.isFinite(Number(entry.rate_22k)) && Number(entry.rate_22k) > 0) {
        rate = Number(entry.rate_22k);
      } else if (entry && Number.isFinite(Number(entry.basis_spread))) {
        rate = r22 + Number(entry.basis_spread);
      } else {
        rate = r22 + spec.fallbackOffset;
      }
      return [spec.label, formatCompact(rate)];
    });
  }

  /**
   * Generates Live Market Mood Snapshot Card (820 x 560)
   */
  function generateSnapshotCard(marketData = {}) {
    const r22 = Number(marketData.rate_22k);
    if (!Number.isInteger(r22) || r22 < 5000 || r22 > 50000) return null;

    const lang = getActiveLang(marketData.lang);
    const t = LABELS[lang];
    const isLight = getActiveTheme() === "light";
    const chg = Number.isFinite(Number(marketData.change)) ? Number(marketData.change) : 0;
    const moodWeight = [1, 8, 10].includes(Number(marketData.weight)) ? Number(marketData.weight) : 8;
    const mood = getActiveMood(Math.round(chg * moodWeight));
    const p = getMoodPalette(mood, isLight);

    const canvas = document.createElement("canvas");
    const W = 820;
    const H = 560;
    const dpr = Math.min(2, Math.max(1, (typeof window !== "undefined" && window.devicePixelRatio) || 1.5));

    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);

    // 1. Atmospheric mood backdrop
    paintMoodBackdrop(ctx, W, H, p);

    // 2. Minimal header (glowing dot + brand + frosted date pill)
    const dateStr = fmtDatePill(marketData.date, t.latestFix);
    const sessionRaw = sanitizeText(marketData.session, 20);
    const sessionStr = sessionRaw ? `${sessionRaw} Fix` : "MJDMA";
    paintBrandHeader(ctx, W, p, t.brandSnap, t.brandSubSnap, `${dateStr} · ${sessionStr}`);

    // Optional smooth mini sparkline on the right half of hero
    const sparkX = 470;
    const validSpark = Array.isArray(marketData.sparkline)
      ? marketData.sparkline.filter(pt => Number.isFinite(Number(pt && typeof pt === "object" ? pt.rate : pt)) && Number(pt && typeof pt === "object" ? pt.rate : pt) > 0)
      : [];
    const hasSpark = validSpark.length >= 2;
    if (hasSpark) {
      drawSmoothSparkline(ctx, validSpark, sparkX, 126, 304, 86, p.accent, p.accentSoft);
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillStyle = p.inkMuted;
      fitFont(ctx, t.trend30, 600, 11, 9.5, FONT_UI, 304);
      ctx.fillText(t.trend30, 774, 108, 304);
    }

    // 3. Box-free Atmospheric Hero Rate (clamped away from sparkline when present)
    const heroMaxW = hasSpark ? sparkX - 18 - 42 : W - 84;
    const weight = [1, 8, 10].includes(Number(marketData.weight)) ? Number(marketData.weight) : 8;
    const candidateRate8 = Number(marketData.rate_8g);
    const heroVal = weight === 8 && Number.isInteger(candidateRate8) && candidateRate8 > 0
      ? candidateRate8
      : Math.round(r22 * weight);
    const heroLabelMap = { 1: t.hero1g, 8: t.hero8g, 10: t.hero10g };
    const bill8 = Math.round((r22 * 8 * 1.08 + 45) * 1.03);

    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillStyle = p.inkMuted;
    fitFont(ctx, heroLabelMap[weight], 600, 13.5, 11, FONT_UI, heroMaxW);
    ctx.fillText(heroLabelMap[weight], 42, 118, heroMaxW);

    const heroText = formatCompact(heroVal);
    ctx.fillStyle = p.ink;
    fitFont(ctx, heroText, 800, 62, 36, FONT_DISPLAY, heroMaxW);
    ctx.fillText(heroText, 40, 174, heroMaxW);

    // Single-line delta pill right beneath hero numeral (clamped away from sparkline)
    const chgWVal = Math.round(chg * weight);
    const isUp = chgWVal > 0;
    const isDown = chgWVal < 0;
    const chgAbs = Math.abs(chgWVal).toLocaleString("en-IN");
    const chgText = isUp ? `▲ +₹${chgAbs} (${weight}g)` : (isDown ? `▼ -₹${chgAbs} (${weight}g)` : `● ${t.unchanged}`);
    const sublineText = `1g ${formatCompact(r22)}  ·  ${t.billPrefix} ${formatCompact(bill8)}`;

    const maxPillW = hasSpark ? Math.min(220, heroMaxW) : Math.min(340, heroMaxW);
    fitFont(ctx, chgText, 700, 13, 10.5, FONT_UI, maxPillW - 22);
    const chgW = Math.min(maxPillW, ctx.measureText(chgText).width + 26);

    ctx.fillStyle = p.accentSoft;
    roundRect(ctx, 42, 210, chgW, 30, 15);
    ctx.fill();

    ctx.fillStyle = isUp ? p.good : (isDown ? p.bad : p.accent);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(chgText, 42 + chgW / 2, 225, chgW - 16);

    const inlineSubX = 42 + chgW + 14;
    const inlineSubMaxW = (42 + heroMaxW) - inlineSubX;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillStyle = p.inkSub;
    fitFont(ctx, sublineText, 600, 13, 10.5, FONT_UI, Math.max(1, inlineSubMaxW));
    if (inlineSubMaxW >= 100 && ctx.measureText(sublineText).width <= inlineSubMaxW) {
      ctx.fillText(sublineText, inlineSubX, 225, inlineSubMaxW);
    } else {
      // Place neatly below delta pill when sparkline narrows the inline slot
      const stackedMaxW = W - 84;
      fitFont(ctx, sublineText, 600, 12.5, 10.5, FONT_UI, stackedMaxW);
      ctx.fillText(sublineText, 42, 256, stackedMaxW);
    }

    // 4. Frosted 3-Column Purity Cards
    const rawR24 = Number(marketData.rate_24k);
    const r24 = Number.isFinite(rawR24) && rawR24 > 0 ? rawR24 : Math.round(r22 * (0.999 / 0.916));
    const r18 = Math.round(r22 * (0.750 / 0.916));
    const purities = [
      { label: t.p24, sub: t.p24Sub, val: formatCompact(r24) },
      { label: t.p22, sub: t.p22Sub, val: formatCompact(r22), highlight: true },
      { label: t.p18, sub: t.p18Sub, val: formatCompact(r18) }
    ];

    const gridY = 274;
    const gridGap = 14;
    const cardW = (W - 84 - gridGap * 2) / 3;
    const cardH = 128;
    const cardInnerW = cardW - 40;

    purities.forEach((item, i) => {
      const cx = 42 + i * (cardW + gridGap);
      ctx.fillStyle = item.highlight ? p.accentSoft : p.card;
      roundRect(ctx, cx, gridY, cardW, cardH, 20);
      ctx.fill();
      ctx.strokeStyle = item.highlight ? p.accentBorder : p.cardBorder;
      ctx.lineWidth = item.highlight ? 1.5 : 1;
      ctx.stroke();

      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillStyle = item.highlight ? p.accent : p.inkMuted;
      fitFont(ctx, item.label, 700, 11.5, 9.5, FONT_UI, cardInnerW);
      ctx.fillText(item.label, cx + 20, gridY + 30, cardInnerW);

      ctx.fillStyle = p.ink;
      fitFont(ctx, item.val, 800, 30, 18, FONT_DISPLAY, cardInnerW);
      ctx.fillText(item.val, cx + 20, gridY + 72, cardInnerW);

      const subLine = `${item.sub} · ${t.perG}`;
      ctx.fillStyle = p.inkSub;
      fitFont(ctx, subLine, 500, 12, 9.5, FONT_UI, cardInnerW);
      ctx.fillText(subLine, cx + 20, gridY + 102, cardInnerW);
    });

    // 5. Frosted Regional Parity Strip (uses submarket_spreads.regional_parity when provided)
    const stripY = 422;
    const stripW = W - 84;
    ctx.fillStyle = p.card;
    roundRect(ctx, 42, stripY, stripW, 56, 18);
    ctx.fill();
    ctx.strokeStyle = p.cardBorder;
    ctx.lineWidth = 1;
    ctx.stroke();

    const cities = resolveRegionalCities(marketData, r22, t);
    const cityW = stripW / cities.length;
    const cityMaxW = cityW - 16;
    cities.forEach(([name, price], i) => {
      const cx = 42 + i * cityW;
      if (i > 0) {
        ctx.strokeStyle = p.hair;
        ctx.beginPath();
        ctx.moveTo(cx, stripY + 14);
        ctx.lineTo(cx, stripY + 42);
        ctx.stroke();
      }
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = p.inkMuted;
      fitFont(ctx, name, 600, 11, 9, FONT_UI, cityMaxW);
      ctx.fillText(name, cx + cityW / 2, stripY + 20, cityMaxW);

      ctx.fillStyle = p.ink;
      fitFont(ctx, price, 700, 14, 10.5, FONT_DISPLAY, cityMaxW);
      ctx.fillText(price, cx + cityW / 2, stripY + 39, cityMaxW);
    });

    // 6. Clean Footer
    const footerSpan = W - 84;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = p.inkMuted;
    fitFont(ctx, t.snapFooter, 500, 12, 10, FONT_UI, footerSpan * 0.56);
    ctx.fillText(t.snapFooter, 42, 514, footerSpan * 0.56);

    const domain = "subramanillrs.github.io/22k-Next";
    ctx.textAlign = "right";
    ctx.fillStyle = p.accent;
    fitFont(ctx, domain, 700, 12, 10, FONT_UI, footerSpan * 0.41);
    ctx.fillText(domain, W - 42, 514, footerSpan * 0.41);

    ctx.textBaseline = "alphabetic";
    return canvas;
  }

  /**
   * Generates Live Market Mood Quotation Receipt Card (720 x dynamic H)
   */
  function generateReceiptCard(receiptData = {}) {
    const lang = getActiveLang(receiptData.lang);
    const t = LABELS[lang];
    const isLight = getActiveTheme() === "light";
    const mood = getActiveMood(receiptData.change);
    const p = getMoodPalette(mood, isLight);
    const isGramsMode = receiptData.mode === "grams";
    const makingPct = formatPct(receiptData.makingPct, 8);
    const gstPct = formatPct(receiptData.gstPct, 3);

    // Build breakdown rows BEFORE sizing canvas so adding oldGold never collides with footer
    const lines = [
      [t.baseGold, formatMoneyOrRupee(receiptData.base, "₹0"), false],
      [`${t.makingPrefix} (${makingPct}%)`, formatMoneyOrRupee(receiptData.making, "₹0"), false],
      [`${t.gstWord} (${gstPct}%)`, formatMoneyOrRupee(receiptData.gst, "₹0"), false],
      [t.hallmarkFee, formatMoneyOrRupee(receiptData.fee, "₹0"), false]
    ];
    const creditVal = cleanCredit(receiptData.oldGold);
    if (creditVal) {
      lines.push([t.oldGoldCredit, creditVal, true]);
    }

    const W = 720;
    const rowH = 52;
    const boxY = 252;
    const boxH = rowH * lines.length + 24;
    const sumY = boxY + boxH + 18;
    const sumH = 72;
    const H = sumY + sumH + 66; // 640px for 4 rows, 692px for 5 rows
    const dpr = Math.min(2, Math.max(1, (typeof window !== "undefined" && window.devicePixelRatio) || 1.5));

    const canvas = document.createElement("canvas");
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);

    // 1. Atmospheric mood backdrop
    paintMoodBackdrop(ctx, W, H, p);

    // 2. Header
    paintBrandHeader(
      ctx,
      W,
      p,
      isGramsMode ? t.recTitleGrams : t.recTitleValue,
      t.recSub,
      fmtDatePill(receiptData.date, t.latestFixTitle)
    );

    // 3. Total Hero Directly in Atmosphere
    const heroLabel = isGramsMode ? t.heroGrams : t.heroValue;
    const heroTotalText = cleanRupee(receiptData.total, isGramsMode ? "—" : "₹—");
    const heroMaxW = W - 84;

    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillStyle = p.inkMuted;
    fitFont(ctx, heroLabel, 600, 13, 11, FONT_UI, heroMaxW);
    ctx.fillText(heroLabel, 42, 114, heroMaxW);

    ctx.fillStyle = p.ink;
    fitFont(ctx, heroTotalText, 800, 54, 30, FONT_DISPLAY, heroMaxW);
    ctx.fillText(heroTotalText, 40, 166, heroMaxW);

    const metaText = `${makingPct}% ${t.vaWord} · ${gstPct}% ${t.gstWord} · ${t.liveMjdma}`;
    fitFont(ctx, metaText, 600, 12.5, 10, FONT_UI, heroMaxW - 26);
    const metaW = Math.min(heroMaxW, ctx.measureText(metaText).width + 26);
    ctx.fillStyle = p.accentSoft;
    roundRect(ctx, 42, 198, metaW, 28, 14);
    ctx.fill();
    ctx.fillStyle = p.accent;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(metaText, 42 + metaW / 2, 212, metaW - 18);

    // 4. Frosted Hairline Breakdown Card
    ctx.fillStyle = p.card;
    roundRect(ctx, 42, boxY, W - 84, boxH, 22);
    ctx.fill();
    ctx.strokeStyle = p.cardBorder;
    ctx.lineWidth = 1;
    ctx.stroke();

    const rowSpan = W - 128;
    const rowValCap = Math.round(rowSpan * 0.44);
    lines.forEach(([label, val, isCredit], i) => {
      const cy = boxY + 12 + i * rowH + rowH / 2;
      if (i > 0) {
        ctx.strokeStyle = p.hair;
        ctx.beginPath();
        ctx.moveTo(64, boxY + 12 + i * rowH);
        ctx.lineTo(W - 64, boxY + 12 + i * rowH);
        ctx.stroke();
      }
      ctx.textBaseline = "middle";
      ctx.textAlign = "right";
      ctx.fillStyle = isCredit ? p.good : p.ink;
      fitFont(ctx, val, 700, 16, 12, FONT_DISPLAY, rowValCap);
      const valDrawnW = Math.min(rowValCap, ctx.measureText(val).width);
      ctx.fillText(val, W - 64, cy, rowValCap);

      const labelMaxW = Math.max(80, rowSpan - valDrawnW - 18);
      ctx.textAlign = "left";
      ctx.fillStyle = p.inkSub;
      fitFont(ctx, label, 500, 15, 11.5, FONT_UI, labelMaxW);
      ctx.fillText(label, 64, cy, labelMaxW);
    });

    // 5. Net Highlight Footer Card
    ctx.fillStyle = p.accentSoft;
    roundRect(ctx, 42, sumY, W - 84, sumH, 20);
    ctx.fill();
    ctx.strokeStyle = p.accentBorder;
    ctx.lineWidth = 1.25;
    ctx.stroke();

    const sumLabel = isGramsMode ? t.sumGrams : t.sumValue;
    const sumValueText = isGramsMode
      ? formatMoneyOrRupee(receiptData.budget, heroTotalText)
      : heroTotalText;
    const sumValCap = Math.round(rowSpan * 0.54);

    ctx.textBaseline = "middle";
    ctx.textAlign = "right";
    ctx.fillStyle = p.ink;
    fitFont(ctx, sumValueText, 800, 28, 17, FONT_DISPLAY, sumValCap);
    const sumValW = Math.min(sumValCap, ctx.measureText(sumValueText).width);
    ctx.fillText(sumValueText, W - 64, sumY + sumH / 2 + 1, sumValCap);

    const sumLabelMaxW = Math.max(80, rowSpan - sumValW - 18);
    ctx.textAlign = "left";
    ctx.fillStyle = p.accent;
    fitFont(ctx, sumLabel, 700, 14, 11, FONT_UI, sumLabelMaxW);
    ctx.fillText(sumLabel, 64, sumY + sumH / 2, sumLabelMaxW);

    // 6. Bottom Brand Footer
    const footerSpan = W - 84;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = p.inkMuted;
    fitFont(ctx, t.recFooter, 500, 12, 10, FONT_UI, footerSpan * 0.54);
    ctx.fillText(t.recFooter, 42, H - 30, footerSpan * 0.54);

    const domain = "subramanillrs.github.io/22k-Next";
    ctx.textAlign = "right";
    ctx.fillStyle = p.accent;
    fitFont(ctx, domain, 700, 12, 10, FONT_UI, footerSpan * 0.43);
    ctx.fillText(domain, W - 42, H - 30, footerSpan * 0.43);

    ctx.textBaseline = "alphabetic";
    return canvas;
  }

  return {
    generateSnapshotCard,
    generateReceiptCard
  };
});
