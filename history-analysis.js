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

  function computeMetrics(series) {
    const n = series.length;
    if (n < 2) return null;
    const returns = [];
    for (let i = 1; i < n; i++) {
      returns.push((series[i].close - series[i - 1].close) / series[i - 1].close);
    }
    const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
    const variance = returns.reduce((acc, r) => acc + Math.pow(r - mean, 2), 0) / Math.max(1, returns.length - 1);
    const annVol = Math.sqrt(variance) * Math.sqrt(252) * 100;

    let peak = series[0].close;
    let maxDd = 0;
    for (let i = 0; i < n; i++) {
      const p = series[i].close;
      if (p >= peak) peak = p;
      const dd = (p - peak) / peak;
      if (dd < maxDd) maxDd = dd;
    }
    const totalReturn = ((series[n - 1].close - series[0].close) / series[0].close) * 100;
    return { count: n, totalReturn, annVol, maxDdPct: maxDd * 100 };
  }

  function render() {
    const el = document.getElementById("hist-kpi-grid");
    if (!el) return;
    const m = computeMetrics(loadSeries());
    if (!m) return;
    el.innerHTML =
      `<div>筆數: ${m.count}</div>` +
      `<div>總報酬: ${m.totalReturn.toFixed(2)}%</div>` +
      `<div>年化波動度: ${m.annVol.toFixed(2)}%</div>` +
      `<div>最大回撤: ${m.maxDdPct.toFixed(2)}%</div>`;
  }

  window.TWSTOCK_HIST = { render, loadSeries, computeMetrics, STORAGE_KEY };
  document.addEventListener("DOMContentLoaded", render);
})();
