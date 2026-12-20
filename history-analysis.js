(function () {
  "use strict";

  const STORAGE_KEY = "twstock_history_series_v1";

  function generateDemoSeries(days = 220) {
    const out = [];
    let price = 100;
    const start = new Date("2026-03-01T00:00:00Z");
    let seed = 42;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    for (let i = 0; i < days; i++) {
      const d = new Date(start.getTime() + i * 86400000);
      const day = d.getUTCDay();
      if (day === 0 || day === 6) continue;
      const ret = (rand() - 0.485) * 0.028;
      price = Math.max(10, Number((price * (1 + ret)).toFixed(2)));
      out.push({ date: d.toISOString().slice(0, 10), close: price });
    }
    return out;
  }

  function normalizeSeries(rawList) {
    if (!Array.isArray(rawList)) return [];
    const map = new Map();
    rawList.forEach((item) => {
      if (!item || typeof item !== "object") return;
      const dateStr = String(item.date || "").trim();
      const closeVal = Number(item.close);
      if (!dateStr || !Number.isFinite(Date.parse(dateStr))) return;
      if (!Number.isFinite(closeVal) || closeVal <= 0) return;
      map.set(dateStr, { date: dateStr, close: Number(closeVal.toFixed(4)) });
    });
    return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
  }

  function loadSeries() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      const norm = normalizeSeries(saved);
      if (norm.length >= 2) return norm;
    } catch (_) {}
    const demo = generateDemoSeries(220);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(demo));
    return demo;
  }

  function parseCsv(text) {
    const clean = text.replace(/^\uFEFF/, "").trim();
    const lines = clean.split(/\r?\n/).filter(Boolean);
    const list = [];
    for (let i = 0; i < lines.length; i++) {
      const parts = lines[i].split(",").map((s) => s.trim());
      if (parts.length < 2) continue;
      if (i === 0 && isNaN(Number(parts[1]))) continue;
      list.push({ date: parts[0], close: Number(parts[1]) });
    }
    return normalizeSeries(list);
  }

  function computeMetrics(series) {
    const n = series.length;
    if (n < 2) return null;

    const returns = [];
    let upDays = 0, downDays = 0, flatDays = 0;
    for (let i = 1; i < n; i++) {
      const r = (series[i].close - series[i - 1].close) / series[i - 1].close;
      returns.push(r);
      if (r > 0) upDays++;
      else if (r < 0) downDays++;
      else flatDays++;
    }

    const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
    const variance = returns.reduce((acc, r) => acc + Math.pow(r - mean, 2), 0) / Math.max(1, returns.length - 1);
    const annVol = Math.sqrt(variance) * Math.sqrt(252) * 100;

    let peak = series[0].close;
    let peakDate = series[0].date;
    let maxDd = 0;
    let mddPeakDate = series[0].date;
    let mddTroughDate = series[0].date;
    const drawdowns = [];

    for (let i = 0; i < n; i++) {
      const p = series[i].close;
      if (p >= peak) {
        peak = p;
        peakDate = series[i].date;
      }
      const dd = (p - peak) / peak;
      drawdowns.push({ date: series[i].date, dd: dd * 100 });
      if (dd < maxDd) {
        maxDd = dd;
        mddPeakDate = peakDate;
        mddTroughDate = series[i].date;
      }
    }

    const startPrice = series[0].close;
    const endPrice = series[n - 1].close;
    const totalReturn = ((endPrice - startPrice) / startPrice) * 100;
    const recovered = endPrice >= peak;

    return {
      count: n,
      startDate: series[0].date,
      endDate: series[n - 1].date,
      startPrice,
      endPrice,
      totalReturn,
      annVol,
      maxDdPct: maxDd * 100,
      mddPeakDate,
      mddTroughDate,
      recovered,
      upPct: (upDays / returns.length) * 100,
      downPct: (downDays / returns.length) * 100,
      flatPct: (flatDays / returns.length) * 100,
      drawdowns
    };
  }

  function renderLineSvg(points, valueKey, color, isArea = false, ySuffix = "") {
    const W = 720, H = 180, padL = 48, padR = 16, padT = 14, padB = 26;
    const vals = points.map((p) => p[valueKey]);
    let minV = Math.min(...vals);
    let maxV = Math.max(...vals);
    if (minV === maxV) { minV -= 1; maxV += 1; }

    const xOf = (i) => padL + (i / Math.max(1, points.length - 1)) * (W - padL - padR);
    const yOf = (v) => padT + ((maxV - v) / (maxV - minV)) * (H - padT - padB);

    const pathD = points.map((p, i) => `${i === 0 ? "M" : "L"}${xOf(i).toFixed(1)},${yOf(p[valueKey]).toFixed(1)}`).join(" ");
    const zeroY = isArea ? yOf(Math.min(0, maxV)) : H - padB;
    const areaD = isArea ? `${pathD} L${xOf(points.length - 1).toFixed(1)},${zeroY.toFixed(1)} L${xOf(0).toFixed(1)},${zeroY.toFixed(1)} Z` : "";

    return `
      <svg viewBox="0 0 ${W} ${H}" style="width:100%; height:auto; display:block; background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px;">
        <text x="${padL - 6}" y="${padT + 4}" text-anchor="end" font-size="10" fill="#64748b">${maxV.toFixed(1)}${ySuffix}</text>
        <text x="${padL - 6}" y="${H - padB}" text-anchor="end" font-size="10" fill="#64748b">${minV.toFixed(1)}${ySuffix}</text>
        <text x="${padL}" y="${H - 8}" text-anchor="start" font-size="10" fill="#64748b">${points[0].date}</text>
        <text x="${W - padR}" y="${H - 8}" text-anchor="end" font-size="10" fill="#64748b">${points[points.length - 1].date}</text>
        ${isArea ? `<path d="${areaD}" fill="${color}" fill-opacity="0.18" />` : ""}
        <path d="${pathD}" fill="none" stroke="${color}" stroke-width="2" />
      </svg>`;
  }

  function exportHistoryBackup() {
    return {
      storageKey: STORAGE_KEY,
      exportedAt: new Date().toISOString(),
      historySeries: loadSeries()
    };
  }

  function restoreHistoryBackup(payload, options = { strict: true }) {
    const rawList = Array.isArray(payload)
      ? payload
      : payload && Array.isArray(payload.historySeries)
        ? payload.historySeries
        : null;
    if (!rawList) return { ok: false, reason: "缺少 historySeries 陣列" };
    const normalized = normalizeSeries(rawList);
    if (options.strict && normalized.length < 2) {
      return { ok: false, reason: "有效歷史收盤資料不足 2 筆" };
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
    render();
    return { ok: true, count: normalized.length };
  }

  function render() {
    const grid = document.getElementById("hist-kpi-grid");
    const warn = document.getElementById("hist-warning");
    const priceEl = document.getElementById("hist-price-chart");
    const ddEl = document.getElementById("hist-dd-chart");
    const rangeSel = document.getElementById("hist-range-select");
    if (!grid || !priceEl || !ddEl || !rangeSel) return;

    const full = loadSeries();
    const limit = Number(rangeSel.value);
    const slice = limit > 0 && full.length > limit ? full.slice(full.length - limit) : full;
    const m = computeMetrics(slice);
    if (!m) {
      grid.innerHTML = `<div style="color:#b91c1c; font-size:0.85rem;">資料不足 2 筆，無法計算歷史統計。</div>`;
      return;
    }

    if (warn) {
      if (m.count < 60) {
        warn.style.display = "block";
        warn.textContent = `目前僅 ${m.count} 筆樣本（少於 60 個交易日），波動度與最大回撤僅供短期參考。`;
      } else {
        warn.style.display = "none";
      }
    }

    const retColor = m.totalReturn >= 0 ? "#0f766e" : "#b91c1c";
    grid.innerHTML = `
      <div style="padding:10px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px;">
        <div style="font-size:0.75rem; color:#64748b;">區間總報酬 (${m.count}日)</div>
        <div style="font-size:1.15rem; font-weight:700; color:${retColor};">${m.totalReturn >= 0 ? "+" : ""}${m.totalReturn.toFixed(2)}%</div>
        <div style="font-size:0.72rem; color:#64748b;">${m.startPrice} → ${m.endPrice}</div>
      </div>
      <div style="padding:10px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px;">
        <div style="font-size:0.75rem; color:#64748b;">年化波動度</div>
        <div style="font-size:1.15rem; font-weight:700; color:#0f172a;">${m.annVol.toFixed(2)}%</div>
        <div style="font-size:0.72rem; color:#64748b;">日報酬標準差 × √252</div>
      </div>
      <div style="padding:10px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px;">
        <div style="font-size:0.75rem; color:#64748b;">最大回撤 (MDD)</div>
        <div style="font-size:1.15rem; font-weight:700; color:#b91c1c;">${m.maxDdPct.toFixed(2)}%</div>
        <div style="font-size:0.72rem; color:#64748b;">${m.mddPeakDate} → ${m.mddTroughDate} (${m.recovered ? "已收復" : "未收復"})</div>
      </div>
      <div style="padding:10px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px;">
        <div style="font-size:0.75rem; color:#64748b;">漲跌天數佔比</div>
        <div style="font-size:1.0rem; font-weight:700; color:#0f172a;">漲 ${m.upPct.toFixed(1)}% / 跌 ${m.downPct.toFixed(1)}%</div>
        <div style="font-size:0.72rem; color:#64748b;">持平 ${m.flatPct.toFixed(1)}%</div>
      </div>
    `;

    priceEl.innerHTML = renderLineSvg(slice, "close", "#0284c7", false, "");
    ddEl.innerHTML = renderLineSvg(m.drawdowns, "dd", "#dc2626", true, "%");
  }

  function bindEvents() {
    const rangeSel = document.getElementById("hist-range-select");
    const fileInput = document.getElementById("hist-file-input");
    const resetBtn = document.getElementById("hist-reset-demo-btn");

    if (rangeSel) rangeSel.addEventListener("change", render);

    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(generateDemoSeries(220)));
        render();
      });
    }

    if (fileInput) {
      fileInput.addEventListener("change", (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          const text = String(reader.result || "");
          let parsed = [];
          try {
            if (file.name.toLowerCase().endsWith(".json")) {
              const json = JSON.parse(text.replace(/^\uFEFF/, ""));
              parsed = normalizeSeries(Array.isArray(json) ? json : (json.historySeries || json.closeSeries));
            } else {
              parsed = parseCsv(text);
            }
          } catch (_) {
            alert("檔案解析失敗，請確認格式為 CSV (date,close) 或 JSON 陣列。");
            return;
          }
          if (parsed.length < 2) {
            alert("有效收盤價資料不足 2 筆。");
            return;
          }
          localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
          render();
          fileInput.value = "";
        };
        reader.readAsText(file, "utf-8");
      });
    }
  }

  window.TWSTOCK_HIST = {
    render,
    loadSeries,
    computeMetrics,
    exportBackup: exportHistoryBackup,
    restoreBackup: restoreHistoryBackup,
    STORAGE_KEY
  };

  document.addEventListener("DOMContentLoaded", () => {
    bindEvents();
    render();
  });
})();
