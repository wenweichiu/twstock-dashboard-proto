(function () {
  "use strict";
  const CF_KEY = "twstock_cashflow_v1";

  function loadCf() {
    try {
      const d = JSON.parse(localStorage.getItem(CF_KEY) || "null");
      if (d && typeof d === "object") return d;
    } catch (_) {}
    return { income: 60000, fixed: 32000, variable: 10000, dividend: 3000, emergency: 180000 };
  }

  function renderCf() {
    const out = document.getElementById("cf-result");
    if (!out) return;
    const v = (id) => {
      const el = document.getElementById(id);
      return el ? Math.max(0, Number(el.value) || 0) : 0;
    };
    const data = {
      income: v("cf-income"),
      fixed: v("cf-fixed"),
      variable: v("cf-variable"),
      dividend: v("cf-dividend"),
      emergency: v("cf-emergency")
    };
    localStorage.setItem(CF_KEY, JSON.stringify(data));
    const surplus = Math.max(0, data.income + data.dividend - data.fixed - data.variable);
    const months = data.fixed > 0 ? (data.emergency / data.fixed).toFixed(1) : "∞";
    const coverPct = data.fixed > 0 ? ((data.dividend / data.fixed) * 100).toFixed(1) : "0.0";

    out.innerHTML =
      `<div style="padding:8px 10px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;">可投入資金池：<b>NT$${surplus.toLocaleString()}</b></div>` +
      `<div style="padding:8px 10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;">緊急預備金月數：<b>${months} 個月</b></div>` +
      `<div style="padding:8px 10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;">股息覆蓋固定支出：<b>${coverPct}%</b></div>`;
  }

  function initCf() {
    const d = loadCf();
    const map = { "cf-income": d.income, "cf-fixed": d.fixed, "cf-variable": d.variable, "cf-dividend": d.dividend, "cf-emergency": d.emergency };
    Object.keys(map).forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        el.value = String(map[id]);
        el.addEventListener("input", renderCf);
      }
    });
    renderCf();
  }

  document.addEventListener("DOMContentLoaded", initCf);
})();
