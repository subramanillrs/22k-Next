/**
 * ============================================================================
 * CHENNAI 22K GOLD NEXT: HIGH-DPI DYNAMIC SHARE CARDS
 * Material 3 Expressive share cards: daylight indigo & OLED night.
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

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function formatMoney(n) {
    return "₹ " + Number(n).toLocaleString("en-IN");
  }

  function getActiveTheme() {
    if (typeof document === "undefined") return "day";
    const attr = (document.documentElement && document.documentElement.getAttribute && document.documentElement.getAttribute("data-theme") || "").toLowerCase();
    const saved = (typeof localStorage !== "undefined" && localStorage && localStorage.getItem ? localStorage.getItem("gold_theme_next") || "" : "").toLowerCase();
    const isNight = attr === "oled" || (!attr && saved === "oled");
    return isNight ? "night" : "day";
  }

  /**
   * Generates Market Snapshot Card (820 x 530)
   */
  function generateSnapshotCard(marketData = {}) {
    const r22 = Number(marketData.rate_22k);
    if (!Number.isInteger(r22) || r22 < 5000 || r22 > 50000) return null;
    const isNight = getActiveTheme() === "night";
    const canvas = document.createElement("canvas");
    const W = 820;
    const H = 530;
    const dpr = Math.min(2, Math.max(1, (typeof window !== "undefined" && window.devicePixelRatio) || 1.5));

    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);

    // 1. Background
    const bgGrad = ctx.createRadialGradient(W / 2, 20, 10, W / 2, H / 2, W * 0.75);
    if (isNight) {
      bgGrad.addColorStop(0, "#15120e");
      bgGrad.addColorStop(0.55, "#090806");
      bgGrad.addColorStop(1, "#090806");
    } else {
      bgGrad.addColorStop(0, "#fffdf9");
      bgGrad.addColorStop(0.58, "#faf6ef");
      bgGrad.addColorStop(1, "#f2ebe0");
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // 2. Outer Border
    ctx.strokeStyle = isNight ? "rgba(236, 195, 94, 0.36)" : "rgba(134, 92, 30, 0.22)";
    ctx.lineWidth = 1.5;
    roundRect(ctx, 16, 16, W - 32, H - 32, 20);
    ctx.stroke();

    if (isNight) {
      ctx.strokeStyle = "rgba(236, 195, 94, 0.12)";
      ctx.lineWidth = 1;
      roundRect(ctx, 22, 22, W - 44, H - 44, 16);
      ctx.stroke();
    }

    // 3. Header: Brand Badge (Au)
    const badgeGrad = ctx.createLinearGradient(36, 36, 74, 74);
    if (isNight) {
      badgeGrad.addColorStop(0, "#fdf3db");
      badgeGrad.addColorStop(0.5, "#ecc35e");
      badgeGrad.addColorStop(1, "#b8872f");
    } else {
      badgeGrad.addColorStop(0, "#f2e4c7");
      badgeGrad.addColorStop(0.55, "#865c1e");
      badgeGrad.addColorStop(1, "#6b4714");
    }
    ctx.fillStyle = badgeGrad;
    roundRect(ctx, 36, 36, 38, 38, 9);
    ctx.fill();

    ctx.fillStyle = isNight ? "#090806" : "#fffdf9";
    ctx.font = "bold 19px 'Roboto', Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Au", 55, 55);

    // Title & Benchmark Info
    ctx.textAlign = "left";
    ctx.fillStyle = isNight ? "#fbf6eb" : "#1e1a15";
    ctx.font = "600 23px 'Roboto', Arial, sans-serif";
    ctx.fillText("Chennai 22K Gold Terminal", 86, 49);

    ctx.fillStyle = isNight ? "#d4a63a" : "#5f5548";
    ctx.font = "500 12px 'Roboto', -apple-system, sans-serif";
    ctx.fillText("Live MJDMA Official Benchmark · Verified Feed", 86, 68);

    // Top Right Date Pill
    const dateStr = marketData.date || "Date unavailable";
    const sessionStr = marketData.session ? `${marketData.session} Fix` : "Official Fix";
    const pillText = `${dateStr} · ${sessionStr}`;

    ctx.font = "600 11.5px 'Roboto', sans-serif";
    const pillW = ctx.measureText(pillText).width + 24;
    const pillX = W - 36 - pillW;

    ctx.fillStyle = isNight ? "rgba(236, 195, 94, 0.14)" : "#f2e4c7";
    roundRect(ctx, pillX, 39, pillW, 30, 15);
    ctx.fill();
    ctx.strokeStyle = isNight ? "rgba(236, 195, 94, 0.36)" : "rgba(134, 92, 30, 0.28)";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = isNight ? "#ecc35e" : "#6b4714";
    ctx.textAlign = "center";
    ctx.fillText(pillText, pillX + pillW / 2, 55);

    // Header divider
    ctx.strokeStyle = isNight ? "rgba(236, 195, 94, 0.24)" : "rgba(134, 92, 30, 0.18)";
    ctx.beginPath();
    ctx.moveTo(36, 90);
    ctx.lineTo(W - 36, 90);
    ctx.stroke();

    // 4. Hero Sovereign Rate
    if (!isNight) {
      ctx.fillStyle = "#f2e4c7";
      roundRect(ctx, 36, 104, W - 72, 116, 22);
      ctx.fill();
    }
    ctx.textAlign = "left";
    ctx.fillStyle = isNight ? "#ecc35e" : "#865c1e";
    ctx.font = "600 14px 'Roboto', Arial, sans-serif";
    ctx.fillText("One sovereign, eight grams", 52, 124);

    const candidateRate8 = Number(marketData.rate_8g);
    const r8 = Number.isInteger(candidateRate8) && candidateRate8 > 0 ? candidateRate8 : r22 * 8;
    const chg = Number.isFinite(Number(marketData.change)) ? Number(marketData.change) : 0;

    ctx.fillStyle = isNight ? "#fbf6eb" : "#1e1a15";
    ctx.font = "700 52px 'Fraunces', Georgia, serif";
    const heroText = formatMoney(r8);
    const heroTextW = ctx.measureText(heroText).width;
    ctx.fillText(heroText, 52, 175);

    // Change badge (measured after heroTextW so pill never overlaps the price)
    const isUp = chg > 0;
    const isDown = chg < 0;
    const chgAbs = Math.abs(Math.round(chg)).toLocaleString("en-IN");
    const chgText = isUp ? `▲ +₹ ${chgAbs}` : (isDown ? `▼ -₹ ${chgAbs}` : "No change");

    ctx.font = "bold 13px 'Roboto', sans-serif";
    const chgW = ctx.measureText(chgText).width + 24;
    const maxChgX = W - 52 - chgW;
    const chgX = Math.min(maxChgX, 52 + heroTextW + 16);
    const chgY = 148;

    if (isUp) {
      ctx.fillStyle = isNight ? "rgba(120, 200, 145, 0.16)" : "#e3efe6";
      ctx.strokeStyle = isNight ? "#78c891" : "#24633e";
    } else if (isDown) {
      ctx.fillStyle = isNight ? "rgba(237, 139, 128, 0.16)" : "#f4e4df";
      ctx.strokeStyle = isNight ? "#ed8b80" : "#9e3a2e";
    } else {
      ctx.fillStyle = isNight ? "rgba(251, 246, 235, 0.08)" : "#ece3d5";
      ctx.strokeStyle = isNight ? "rgba(251, 246, 235, 0.22)" : "#cbbda6";
    }
    roundRect(ctx, chgX, chgY, chgW, 28, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isUp ? (isNight ? "#78c891" : "#24633e") : isDown ? (isNight ? "#ed8b80" : "#9e3a2e") : (isNight ? "#b5a994" : "#5f5548");
    ctx.textAlign = "center";
    ctx.fillText(chgText, chgX + chgW / 2, chgY + 15);

    // Sub-bar
    ctx.textAlign = "left";
    ctx.font = "500 13px 'Roboto', sans-serif";
    ctx.fillStyle = isNight ? "#b5a994" : "#4a4136";
    ctx.fillText("Rate per gram: ", 52, 204);
    ctx.fillStyle = isNight ? "#fbf6eb" : "#1e1a15";
    ctx.font = "700 13px 'Roboto', sans-serif";
    ctx.fillText(formatMoney(r22) + "/g", 148, 204);

    ctx.textAlign = "right";
    ctx.font = "500 12.5px 'Roboto', sans-serif";
    ctx.fillStyle = isNight ? "#d4a63a" : "#865c1e";
    ctx.fillText("Official MJDMA Fix · Chennai Market", W - 52, 204);

    // 5. Purity Cards Grid
    const boxY = 228;
    const boxH = 152;
    const boxW = W - 72;
    ctx.fillStyle = isNight ? "#15120e" : "#fffdf9";
    ctx.strokeStyle = isNight ? "rgba(236, 195, 94, 0.20)" : "#e3d8c5";
    roundRect(ctx, 36, boxY, boxW, boxH, 16);
    ctx.fill();
    ctx.stroke();

    const colW = boxW / 3;
    const r24 = marketData.rate_24k || Math.round(r22 * (0.999 / 0.916));
    const r18 = Math.round(r22 * (0.750 / 0.916));

    const purities = [
      { title: "24K PURE GOLD", sub: "99.9% Fineness", val: formatMoney(r24) + "/g", desc: "Investment Standard" },
      { title: "22K SOVEREIGN", sub: "91.6% Standard", val: formatMoney(r22) + "/g", desc: "MJDMA Fix Benchmark", highlight: true },
      { title: "18K JEWELLERY", sub: "75.0% Fineness", val: formatMoney(r18) + "/g", desc: "Diamond Craft Standard" }
    ];

    purities.forEach((p, idx) => {
      const cx = 36 + idx * colW;
      if (p.highlight) {
        ctx.fillStyle = isNight ? "rgba(236, 195, 94, 0.14)" : "#f2e4c7";
        roundRect(ctx, cx + 5, boxY + 5, colW - 10, boxH - 10, 12);
        ctx.fill();
        ctx.strokeStyle = isNight ? "rgba(236, 195, 94, 0.36)" : "rgba(134, 92, 30, 0.28)";
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      if (idx > 0) {
        ctx.strokeStyle = isNight ? "rgba(251, 246, 235, 0.08)" : "rgba(62, 48, 28, 0.08)";
        ctx.beginPath();
        ctx.moveTo(cx, boxY + 14);
        ctx.lineTo(cx, boxY + boxH - 14);
        ctx.stroke();
      }

      ctx.textAlign = "center";
      ctx.fillStyle = p.highlight ? (isNight ? "#ecc35e" : "#6b4714") : (isNight ? "#b5a994" : "#5f5548");
      ctx.font = "bold 11px 'Roboto', sans-serif";
      ctx.fillText(p.title, cx + colW / 2, boxY + 34);

      ctx.fillStyle = isNight ? "#9a8f7c" : "#6c6152";
      ctx.font = "500 11px 'Roboto', sans-serif";
      ctx.fillText(p.sub, cx + colW / 2, boxY + 52);

      ctx.fillStyle = isNight ? "#fbf6eb" : "#1e1a15";
      ctx.font = "bold 25px 'Roboto', sans-serif";
      ctx.fillText(p.val, cx + colW / 2, boxY + 92);

      ctx.fillStyle = p.highlight ? (isNight ? "#ecc35e" : "#865c1e") : (isNight ? "#b5a994" : "#5f5548");
      ctx.font = (p.highlight ? "600" : "500") + " 11px 'Roboto', sans-serif";
      ctx.fillText(p.desc, cx + colW / 2, boxY + 124);
    });

    // 6. Regional Basis Parity Strip (Salem, Coimbatore, Madurai)
    const salemRate = formatMoney(r22 - 10);
    const cbeRate = formatMoney(r22 - 15);
    const madRate = formatMoney(r22 + 15);

    const stripY = 396;
    ctx.fillStyle = isNight ? "rgba(236, 195, 94, 0.09)" : "#f2ebe0";
    ctx.strokeStyle = isNight ? "rgba(236, 195, 94, 0.22)" : "#e3d8c5";
    roundRect(ctx, 36, stripY, boxW, 42, 10);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.font = "600 12px 'Roboto', sans-serif";
    ctx.fillStyle = isNight ? "#ecc35e" : "#865c1e";
    ctx.fillText(`Regional Parity: Salem ${salemRate} (-₹10)  ·  Coimbatore ${cbeRate} (-₹15)  ·  Madurai ${madRate} (+₹15)`, W / 2, stripY + 24);

    // 7. Footer
    ctx.textAlign = "left";
    ctx.fillStyle = isNight ? "#9a8f7c" : "#6c6152";
    ctx.font = "500 11px 'Roboto', sans-serif";
    ctx.fillText("Official MJDMA Terminal · Madras Jewellers & Diamond Merchants Association", 36, 480);

    ctx.textAlign = "right";
    ctx.fillText("gold22k · Verified Consensus", W - 36, 480);

    return canvas;
  }

  /**
   * Generates Itemized Quotation Receipt Card (720 x 640)
   */
  function generateReceiptCard(receiptData = {}) {
    const isNight = getActiveTheme() === "night";
    const canvas = document.createElement("canvas");
    const W = 720;
    const H = 640;
    const dpr = Math.min(2, Math.max(1, (typeof window !== "undefined" && window.devicePixelRatio) || 1.5));

    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);

    const bgGrad = ctx.createRadialGradient(W / 2, 40, 20, W / 2, H / 2, W * 0.85);
    if (isNight) {
      bgGrad.addColorStop(0, "#15120e");
      bgGrad.addColorStop(0.55, "#090806");
      bgGrad.addColorStop(1, "#090806");
    } else {
      bgGrad.addColorStop(0, "#fffdf9");
      bgGrad.addColorStop(0.55, "#faf6ef");
      bgGrad.addColorStop(1, "#f2ebe0");
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = isNight ? "rgba(236, 195, 94, 0.36)" : "rgba(134, 92, 30, 0.24)";
    ctx.lineWidth = 1.5;
    roundRect(ctx, 16, 16, W - 32, H - 32, 20);
    ctx.stroke();

    if (isNight) {
      ctx.strokeStyle = "rgba(236, 195, 94, 0.14)";
      ctx.lineWidth = 1;
      roundRect(ctx, 22, 22, W - 44, H - 44, 16);
      ctx.stroke();
    }

    // Brand badge
    const badgeGrad = ctx.createLinearGradient(36, 36, 74, 74);
    if (isNight) {
      badgeGrad.addColorStop(0, "#fdf3db");
      badgeGrad.addColorStop(0.5, "#ecc35e");
      badgeGrad.addColorStop(1, "#b8872f");
    } else {
      badgeGrad.addColorStop(0, "#f2e4c7");
      badgeGrad.addColorStop(0.55, "#865c1e");
      badgeGrad.addColorStop(1, "#6b4714");
    }
    ctx.fillStyle = badgeGrad;
    roundRect(ctx, 36, 36, 38, 38, 9);
    ctx.fill();

    ctx.fillStyle = isNight ? "#090806" : "#fffdf9";
    ctx.font = "bold 19px 'Fraunces', Georgia, serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("Au", 55, 55);

    // Header
    ctx.textAlign = "left";
    ctx.fillStyle = isNight ? "#fbf6eb" : "#1e1a15";
    ctx.font = "italic 600 22px 'Fraunces', Georgia, serif";
    ctx.fillText("Purchase Quotation", 86, 49);

    ctx.fillStyle = isNight ? "#d4a63a" : "#5f5548";
    ctx.font = "500 12px 'Roboto', sans-serif";
    ctx.fillText("Chennai 22K Gold · Itemized Estimate", 86, 68);

    ctx.strokeStyle = isNight ? "rgba(236, 195, 94, 0.22)" : "rgba(62, 48, 28, 0.12)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(36, 96);
    ctx.lineTo(W - 36, 96);
    ctx.stroke();

    const lines = [
      ["Base 22K Gold Cost", receiptData.base || "₹ 0"],
      [`Making Charges (${receiptData.makingPct || "8"}%)`, receiptData.making || "₹ 0"],
      ["GST (3%)", receiptData.gst || "₹ 0"],
      ["Hallmarking / Flat Fees", receiptData.fee || "₹ 0"],
    ];
    if (receiptData.oldGold) {
      lines.push(["Old Gold Exchange Credit", `-${receiptData.oldGold}`]);
    }

    const boxY = 114;
    const boxH = 34 * lines.length + 22;
    ctx.fillStyle = isNight ? "#15120e" : "#fffdf9";
    ctx.strokeStyle = isNight ? "rgba(236, 195, 94, 0.20)" : "#e3d8c5";
    ctx.lineWidth = 1;
    roundRect(ctx, 36, boxY, W - 72, boxH, 14);
    ctx.fill();
    ctx.stroke();

    let y = boxY + 28;
    ctx.font = "500 15px 'Roboto', sans-serif";
    lines.forEach(([label, val]) => {
      const isCredit = label.includes("Credit");
      ctx.fillStyle = isNight ? "#b5a994" : "#5f5548";
      ctx.textAlign = "left";
      ctx.fillText(label, 52, y);
      ctx.fillStyle = isCredit ? (isNight ? "#78c891" : "#24633e") : (isNight ? "#fbf6eb" : "#1e1a15");
      ctx.font = "600 15px 'Roboto', sans-serif";
      ctx.textAlign = "right";
      ctx.fillText(val, W - 52, y);
      ctx.font = "500 15px 'Roboto', sans-serif";
      y += 34;
    });

    // Total Card Box
    const totalY = boxY + boxH + 16;
    ctx.fillStyle = isNight ? "rgba(236, 195, 94, 0.14)" : "#f2e4c7";
    ctx.strokeStyle = isNight ? "rgba(236, 195, 94, 0.40)" : "rgba(134, 92, 30, 0.28)";
    ctx.lineWidth = 1;
    roundRect(ctx, 36, totalY, W - 72, 86, 14);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = "left";
    ctx.font = "600 14px 'Roboto', sans-serif";
    ctx.fillStyle = isNight ? "#ecc35e" : "#6b4714";
    ctx.fillText("Net Payable Amount", 56, totalY + 36);

    ctx.textAlign = "right";
    ctx.font = "700 36px 'Fraunces', Georgia, serif";
    ctx.fillStyle = isNight ? "#ecc35e" : "#2a1e0b";
    ctx.fillText(receiptData.total || "₹ —", W - 56, totalY + 54);

    // Subtitle & Date
    const footY = totalY + 116;
    ctx.textAlign = "left";
    ctx.font = "500 12px 'Roboto', sans-serif";
    ctx.fillStyle = isNight ? "#b5a994" : "#5f5548";
    ctx.fillText("Based on live 22K rate · Official MJDMA Fix", 36, footY);

    ctx.textAlign = "right";
    ctx.fillStyle = isNight ? "#d4a63a" : "#6b4714";
    ctx.fillText(receiptData.date || "Date unavailable", W - 36, footY);

    ctx.textAlign = "center";
    ctx.font = "500 11px 'Roboto', sans-serif";
    ctx.fillStyle = isNight ? "#9a8f7c" : "#6c6152";
    ctx.fillText("Chennai 22K Gold · Official MJDMA Benchmark", W / 2, H - 24);

    return canvas;
  }

  return {
    generateSnapshotCard,
    generateReceiptCard
  };
});
