(function () {
  "use strict";
  const THRESHOLD_KEY = "twstock_advisor_conc_threshold_v1";

  function getThreshold() {
    const el = document.getElementById("adv-conc-threshold");
    let v = Number(el ? el.value : localStorage.getItem(THRESHOLD_KEY));
    if (!Number.isFinite(v) || v < 5 || v > 100) v = 25;
    if (el) el.value = String(v);
    localStorage.setItem(THRESHOLD_KEY, String(v));
    return v;
  }

  function readJsonStorage(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function classifyVol(v) { return v < 15 ? "低波動 (<15%)" : v <= 28 ? "中波動 (15-28%)" : "高波動 (>28%)"; }
  function classifyDd(d) { const a = Math.abs(d); return a < 10 ? "淺回撤 (<10%)" : a <= 25 ? "中度回撤 (10-25%)" : "深度回撤 (>25%)"; }

  function buildFindings(metrics, threshold) {
    const findings = [];
    if (!metrics) {
      return [{ level: "warn", title: "歷史序列不足", detail: "請先匯入 CSV/JSON 或載入 DEMO1 序列。" }];
    }
    if (metrics.count < 20) findings.push({ level: "warn", title: "樣本極短", detail: `僅 ${metrics.count} 個交易日，統計僅供測試。` });
    else if (metrics.count < 60) findings.push({ level: "info", title: "短樣本提醒", detail: `目前 ${metrics.count} 個交易日，建議搭配較長區間或基準對照。` });

    findings.push({
      level: "info",
      title: `分級：${classifyVol(metrics.annVol)} / ${classifyDd(metrics.maxDdPct)}`,
      detail: `年化波動度 ${metrics.annVol.toFixed(2)}%，最大回撤 ${metrics.maxDdPct.toFixed(2)}%（${metrics.recovered ? "已收復" : "未收復"}）。`
    });

    const constituents = readJsonStorage("twstock_etf_constituents_v1", []);
    if (Array.isArray(constituents) && constituents.length > 0) {
      const map = new Map();
      constituents.forEach((r) => {
        if (!r) return;
        const k = String(r.holding || r.code || "").trim();
        const w = Number(r.weightPct ?? r.weight ?? 0);
        if (k && Number.isFinite(w)) map.set(k, (map.get(k) || 0) + w);
      });
      const hits = Array.from(map.entries()).filter(([, w]) => w >= threshold);
      if (hits.length) {
        findings.push({
          level: "warn",
          title: `集中度達門檻 (>=${threshold}%)`,
          detail: hits.map(([k, w]) => `${k} (${w.toFixed(1)}%)`).join("、")
        });
      }
    }

    findings.push({ level: "action", title: "流程檢核：先備份再調假設", detail: "變更權重或匯入前先匯出 JSON 並用 validate-ext-backup.js 驗證。" });
    findings.push({ level: "action", title: "摩擦檢核：匯費與二代健保", detail: "核對單筆股息是否接近 NT$20,000 門檻與跨行匯費。" });
    return findings;
  }

  function render() {
    const cardsEl = document.getElementById("adv-summary-cards");
    const listEl = document.getElementById("adv-findings-list");
    if (!cardsEl || !listEl) return;

    const threshold = getThreshold();
    let metrics = null;
    if (window.TWSTOCK_HIST && typeof window.TWSTOCK_HIST.loadSeries === "function") {
      const sel = document.getElementById("hist-range-select");
      const full = window.TWSTOCK_HIST.loadSeries();
      const lim = sel ? Number(sel.value) : 0;
      const slice = lim > 0 && full.length > lim ? full.slice(full.length - lim) : full;
      metrics = window.TWSTOCK_HIST.computeMetrics(slice);
    }

    const findings = buildFindings(metrics, threshold);
    const warnCount = findings.filter((f) => f.level === "warn").length;
    const actionCount = findings.filter((f) => f.level === "action").length;

    cardsEl.innerHTML =
      `<div style="padding:10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;">警示: <b>${warnCount}</b> (${threshold}%)</div>` +
      `<div style="padding:10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;">流程: <b>${actionCount}</b></div>` +
      `<div style="padding:10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;">收復: <b>${metrics ? (metrics.recovered ? "已收復" : "未收復") : "無資料"}</b></div>`;

    const styleMap = {
      warn: "background:#fffbeb;border-color:#fde68a;color:#92400e",
      info: "background:#f8fafc;border-color:#cbd5e1;color:#0f172a",
      action: "background:#f0f9ff;border-color:#bae6fd;color:#0369a1"
    };
    listEl.innerHTML = findings.map((f) =>
      `<div style="padding:10px 12px;border:1px solid;border-radius:8px;${styleMap[f.level] || styleMap.info}">` +
      `<b>${f.title}</b><div style="font-size:0.8rem;color:#334155;margin-top:2px;">${f.detail}</div></div>`
    ).join("");
  }

  window.TWSTOCK_ADVISOR = { render, buildFindings, THRESHOLD_KEY };
  document.addEventListener("DOMContentLoaded", () => {
    const btn = document.getElementById("adv-refresh-btn");
    const inp = document.getElementById("adv-conc-threshold");
    const sel = document.getElementById("hist-range-select");
    if (btn) btn.addEventListener("click", render);
    if (inp) inp.addEventListener("change", render);
    if (sel) sel.addEventListener("change", () => setTimeout(render, 0));
    render();
  });
})();
