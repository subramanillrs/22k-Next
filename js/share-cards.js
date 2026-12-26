/**
 * ============================================================================
 * CHENNAI 22K GOLD NEXT: v49 LIVE MARKET MOOD SHARE CARDS
 * Mood-reactive high-DPI cards (Up / Flat / Down × Dark / Light) matching the
 * Plus Jakarta Sans + Inter atmospheric design system.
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

  const FONT_DISPLAY = "'Plus Jakarta Sans', 'Inter', system-ui, -apple-system, sans-serif";
  const FONT_UI = "'Inter', 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif";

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

  function formatCompact(n) {
    const val = Math.round(Number(n) || 0);
    return (val < 0 ? "-₹" : "₹") + Math.abs(val).toLocaleString("en-IN");
  }

  function cleanRupee(str) {
    if (!str) return "₹0";
    return String(str).replace(/₹\s+/g, "₹").trim();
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
    // Glowing mood dot (drawn via roundRect circle for mock-canvas compatibility)
    ctx.fillStyle = p.accentSoft;
    roundRect(ctx, 38, 37, 22, 22, 11);
    ctx.fill();
    ctx.fillStyle = p.accent;
    roundRect(ctx, 43, 42, 12, 12, 6);
    ctx.fill();

    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillStyle = p.ink;
    ctx.font = `700 20px ${FONT_DISPLAY}`;
    ctx.fillText(titleText, 70, 48);

    const titleW = ctx.measureText(titleText).width;
    ctx.fillStyle = p.inkMuted;
    ctx.font = `600 13px ${FONT_UI}`;
    ctx.fillText(subText, 70 + titleW + 10, 49);

    if (pillText) {
      ctx.font = `600 12px ${FONT_UI}`;
      const pillW = ctx.measureText(pillText).width + 26;
      const pillX = W - 38 - pillW;
      ctx.fillStyle = p.pillBg;
      roundRect(ctx, pillX, 33, pillW, 30, 15);
      ctx.fill();
      ctx.strokeStyle = p.cardBorder;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = p.inkSub;
      ctx.textAlign = "center";
      ctx.fillText(pillText, pillX + pillW / 2, 48);
    }
  }

  function drawSmoothSparkline(ctx, values, x, y, w, h, strokeColor, fillTopColor) {
    if (!Array.isArray(values) || values.length < 2) return;
    const nums = values.map(v => Number(v && typeof v === "object" ? v.rate : v)).filter(n => Number.isFinite(n) && n > 0);
    if (nums.length < 2) return;
    const min = Math.min(...nums);
    const max = Math.max(...nums);
    const span = Math.max(1, max - min);
    const pts = nums.map((n, i) => [
      x + (i / (nums.length - 1)) * w,
      y + (1 - (n - min) / span) * h
    ]);

    // Catmull-Rom interpolation using plain lineTo segments (works cleanly on mock canvas too)
    const dense = [];
    const steps = 6;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[Math.min(pts.length - 1, i + 2)];
      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        const t2 = t * t;
        const t3 = t2 * t;
        const px = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
        const py = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
        dense.push([px, py]);
      }
    }
    dense.push(pts[pts.length - 1]);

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

    // Smooth curve stroke
    ctx.beginPath();
    ctx.moveTo(dense[0][0], dense[0][1]);
    for (let i = 1; i < dense.length; i++) ctx.lineTo(dense[i][0], dense[i][1]);
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 3;
    ctx.stroke();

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

  /**
   * Generates Live Market Mood Snapshot Card (820 x 560)
   */
  function generateSnapshotCard(marketData = {}) {
    const r22 = Number(marketData.rate_22k);
    if (!Number.isInteger(r22) || r22 < 5000 || r22 > 50000) return null;

    const isLight = getActiveTheme() === "light";
    const chg = Number.isFinite(Number(marketData.change)) ? Number(marketData.change) : 0;
    const mood = getActiveMood(chg);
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
    const fmtDatePill = (d) => {
      if (!d) return "Latest fix";
      const m = String(d).match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (!m) return String(d);
      const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
      const mo = months[Number(m[2]) - 1] || m[2];
      return `${Number(m[3])} ${mo} ${m[1]}`;
    };
    const dateStr = fmtDatePill(marketData.date);
    const sessionStr = marketData.session ? `${marketData.session} Fix` : "MJDMA";
    paintBrandHeader(ctx, W, p, "Chennai 22K", "916", `${dateStr} · ${sessionStr}`);

    // Optional smooth mini sparkline on the right half of hero
    const hasSpark = Array.isArray(marketData.sparkline) && marketData.sparkline.length >= 2;
    if (hasSpark) {
      drawSmoothSparkline(ctx, marketData.sparkline, 470, 126, 304, 86, p.accent, p.accentSoft);
      ctx.textAlign = "right";
      ctx.fillStyle = p.inkMuted;
      ctx.font = `600 11px ${FONT_UI}`;
      ctx.fillText("30-Day Trend", 774, 108);
    }

    // 3. Box-free Atmospheric Hero Rate
    const weight = [1, 8, 10].includes(Number(marketData.weight)) ? Number(marketData.weight) : 8;
    const candidateRate8 = Number(marketData.rate_8g);
    const heroVal = weight === 8 && Number.isInteger(candidateRate8) && candidateRate8 > 0
      ? candidateRate8
      : Math.round(r22 * weight);
    const heroLabelMap = { 1: "1g · 22K Hallmark", 8: "1 Sovereign · 8g Hallmark", 10: "10g · 22K Hallmark" };
    const bill8 = Math.round((r22 * 8 * 1.08 + 45) * 1.03);

    ctx.textAlign = "left";
    ctx.fillStyle = p.inkMuted;
    ctx.font = `600 13.5px ${FONT_UI}`;
    ctx.fillText(heroLabelMap[weight], 42, 118);

    ctx.fillStyle = p.ink;
    ctx.font = `800 62px ${FONT_DISPLAY}`;
    const heroText = formatCompact(heroVal);
    ctx.fillText(heroText, 40, 174);

    // Single-line delta pill right beneath hero numeral
    const chgWVal = Math.round(chg * weight);
    const isUp = chgWVal > 0;
    const isDown = chgWVal < 0;
    const chgAbs = Math.abs(chgWVal).toLocaleString("en-IN");
    const chgText = isUp ? `▲ +₹${chgAbs} (${weight}g)` : (isDown ? `▼ -₹${chgAbs} (${weight}g)` : "● Unchanged");

    ctx.font = `700 13px ${FONT_UI}`;
    const chgW = ctx.measureText(chgText).width + 26;
    ctx.fillStyle = p.accentSoft;
    roundRect(ctx, 42, 210, chgW, 30, 15);
    ctx.fill();

    ctx.fillStyle = isUp ? p.good : (isDown ? p.bad : p.accent);
    ctx.textAlign = "center";
    ctx.fillText(chgText, 42 + chgW / 2, 225);

    ctx.textAlign = "left";
    ctx.fillStyle = p.inkSub;
    ctx.font = `600 13px ${FONT_UI}`;
    ctx.fillText(`1g ${formatCompact(r22)}  ·  8g Est. Bill ${formatCompact(bill8)}`, 42 + chgW + 16, 225);

    // 4. Frosted 3-Column Purity Cards
    const r24 = Number(marketData.rate_24k) || Math.round(r22 * (0.999 / 0.916));
    const r18 = Math.round(r22 * (0.750 / 0.916));
    const purities = [
      { label: "24K PURE", sub: "99.9% bullion", val: formatCompact(r24) },
      { label: "22K HALLMARK", sub: "916 standard", val: formatCompact(r22), highlight: true },
      { label: "18K STUDDED", sub: "750 jewellery", val: formatCompact(r18) }
    ];

    const gridY = 274;
    const gridGap = 14;
    const cardW = (W - 84 - gridGap * 2) / 3;
    const cardH = 128;

    purities.forEach((item, i) => {
      const cx = 42 + i * (cardW + gridGap);
      ctx.fillStyle = item.highlight ? p.accentSoft : p.card;
      roundRect(ctx, cx, gridY, cardW, cardH, 20);
      ctx.fill();
      ctx.strokeStyle = item.highlight ? p.accentBorder : p.cardBorder;
      ctx.lineWidth = item.highlight ? 1.5 : 1;
      ctx.stroke();

      ctx.textAlign = "left";
      ctx.fillStyle = item.highlight ? p.accent : p.inkMuted;
      ctx.font = `700 11.5px ${FONT_UI}`;
      ctx.fillText(item.label, cx + 20, gridY + 30);

      ctx.fillStyle = p.ink;
      ctx.font = `800 30px ${FONT_DISPLAY}`;
      ctx.fillText(item.val, cx + 20, gridY + 72);

      ctx.fillStyle = p.inkSub;
      ctx.font = `500 12px ${FONT_UI}`;
      ctx.fillText(`${item.sub} · per g`, cx + 20, gridY + 102);
    });

    // 5. Frosted Regional Parity Strip
    const stripY = 422;
    const stripW = W - 84;
    ctx.fillStyle = p.card;
    roundRect(ctx, 42, stripY, stripW, 56, 18);
    ctx.fill();
    ctx.strokeStyle = p.cardBorder;
    ctx.lineWidth = 1;
    ctx.stroke();

    const cities = [
      ["Salem", formatCompact(r22 - 10)],
      ["Coimbatore", formatCompact(r22 - 15)],
      ["Madurai", formatCompact(r22 + 15)],
      ["Trichy", formatCompact(r22 - 5)]
    ];
    const cityW = stripW / cities.length;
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
      ctx.fillStyle = p.inkMuted;
      ctx.font = `600 11px ${FONT_UI}`;
      ctx.fillText(name, cx + cityW / 2, stripY + 20);
      ctx.fillStyle = p.ink;
      ctx.font = `700 14px ${FONT_DISPLAY}`;
      ctx.fillText(price, cx + cityW / 2, stripY + 39);
    });

    // 6. Clean Footer
    ctx.textAlign = "left";
    ctx.fillStyle = p.inkMuted;
    ctx.font = `500 12px ${FONT_UI}`;
    ctx.fillText("Official MJDMA Benchmark · Chennai", 42, 514);

    ctx.textAlign = "right";
    ctx.fillStyle = p.accent;
    ctx.font = `700 12px ${FONT_UI}`;
    ctx.fillText("subramanillrs.github.io/22k-Next", W - 42, 514);

    return canvas;
  }

  /**
   * Generates Live Market Mood Quotation Receipt Card (720 x 640)
   */
  function generateReceiptCard(receiptData = {}) {
    const isLight = getActiveTheme() === "light";
    const mood = getActiveMood(receiptData.change);
    const p = getMoodPalette(mood, isLight);

    const canvas = document.createElement("canvas");
    const W = 720;
    const H = 640;
    const dpr = Math.min(2, Math.max(1, (typeof window !== "undefined" && window.devicePixelRatio) || 1.5));

    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);

    // 1. Atmospheric mood backdrop
    paintMoodBackdrop(ctx, W, H, p);

    // 2. Header
    const fmtRecDate = (d) => {
      if (!d) return "Latest Fix";
      const m = String(d).match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (!m) return String(d);
      const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
      return `${Number(m[3])} ${months[Number(m[2]) - 1] || m[2]} ${m[1]}`;
    };
    paintBrandHeader(ctx, W, p, "Purchase Quotation", "Chennai 22K", fmtRecDate(receiptData.date));

    // 3. Total Hero Directly in Atmosphere
    ctx.textAlign = "left";
    ctx.fillStyle = p.inkMuted;
    ctx.font = `600 13px ${FONT_UI}`;
    ctx.fillText("Net Payable Estimate", 42, 114);

    ctx.fillStyle = p.ink;
    ctx.font = `800 54px ${FONT_DISPLAY}`;
    ctx.fillText(cleanRupee(receiptData.total || "₹—"), 40, 166);

    ctx.font = `600 12.5px ${FONT_UI}`;
    const metaText = `${receiptData.makingPct || "8"}% VA · 3% GST · Live MJDMA rate`;
    const metaW = ctx.measureText(metaText).width + 26;
    ctx.fillStyle = p.accentSoft;
    roundRect(ctx, 42, 198, metaW, 28, 14);
    ctx.fill();
    ctx.fillStyle = p.accent;
    ctx.textAlign = "center";
    ctx.fillText(metaText, 42 + metaW / 2, 212);

    // 4. Frosted Hairline Breakdown Card
    const lines = [
      ["Base 22K Gold", cleanRupee(receiptData.base || "₹0")],
      [`Making Charges (${receiptData.makingPct || "8"}%)`, cleanRupee(receiptData.making || "₹0")],
      ["GST (3%)", cleanRupee(receiptData.gst || "₹0")],
      ["Hallmarking Fee", cleanRupee(receiptData.fee || "₹0")]
    ];
    if (receiptData.oldGold) {
      lines.push(["Old Gold Exchange Credit", `-${cleanRupee(receiptData.oldGold)}`]);
    }

    const rowH = 52;
    const boxY = 252;
    const boxH = rowH * lines.length + 24;
    ctx.fillStyle = p.card;
    roundRect(ctx, 42, boxY, W - 84, boxH, 22);
    ctx.fill();
    ctx.strokeStyle = p.cardBorder;
    ctx.lineWidth = 1;
    ctx.stroke();

    lines.forEach(([label, val], i) => {
      const cy = boxY + 12 + i * rowH + rowH / 2;
      const isCredit = label.includes("Credit");
      if (i > 0) {
        ctx.strokeStyle = p.hair;
        ctx.beginPath();
        ctx.moveTo(64, boxY + 12 + i * rowH);
        ctx.lineTo(W - 64, boxY + 12 + i * rowH);
        ctx.stroke();
      }
      ctx.textAlign = "left";
      ctx.fillStyle = p.inkSub;
      ctx.font = `500 15px ${FONT_UI}`;
      ctx.fillText(label, 64, cy);

      ctx.textAlign = "right";
      ctx.fillStyle = isCredit ? p.good : p.ink;
      ctx.font = `700 16px ${FONT_DISPLAY}`;
      ctx.fillText(val, W - 64, cy);
    });

    // 5. Net Highlight Footer Card
    const sumY = boxY + boxH + 18;
    ctx.fillStyle = p.accentSoft;
    roundRect(ctx, 42, sumY, W - 84, 72, 20);
    ctx.fill();
    ctx.strokeStyle = p.accentBorder;
    ctx.lineWidth = 1.25;
    ctx.stroke();

    ctx.textAlign = "left";
    ctx.fillStyle = p.accent;
    ctx.font = `700 14px ${FONT_UI}`;
    ctx.fillText("Total Payable", 64, sumY + 36);

    ctx.textAlign = "right";
    ctx.fillStyle = p.ink;
    ctx.font = `800 28px ${FONT_DISPLAY}`;
    ctx.fillText(cleanRupee(receiptData.total || "₹—"), W - 64, sumY + 37);

    // 6. Bottom Brand Footer
    ctx.textAlign = "left";
    ctx.fillStyle = p.inkMuted;
    ctx.font = `500 12px ${FONT_UI}`;
    ctx.fillText("Chennai 22K · Itemized Estimate", 42, H - 30);

    ctx.textAlign = "right";
    ctx.fillStyle = p.accent;
    ctx.font = `700 12px ${FONT_UI}`;
    ctx.fillText("subramanillrs.github.io/22k-Next", W - 42, H - 30);

    return canvas;
  }

  return {
    generateSnapshotCard,
    generateReceiptCard
  };
});
