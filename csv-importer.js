(function () {
  "use strict";
  const HIST_KEY = "twstock_history_series_v1";

  function parseTableText(raw) {
    const clean = String(raw || "").replace(/^\uFEFF/, "").trim();
    if (!clean) return [];
    const lines = clean.split(/\r?\n/).filter(Boolean);
    const delim = lines[0].includes("\t") ? "\t" : ",";
    const out = [];
    for (let i = 0; i < lines.length; i++) {
      const cols = lines[i].split(delim).map((s) => s.trim());
      if (cols.length < 2) continue;
      if (i === 0 && isNaN(Number(cols[1]))) continue;
      const d = cols[0].replace(/\//g, "-");
      const c = Number(cols[1]);
      if (!d || !Number.isFinite(Date.parse(d)) || !Number.isFinite(c) || c <= 0) continue;
      out.push({ date: d, close: Number(c.toFixed(4)) });
    }
    return out;
  }

  function mergeSeries(existing, incoming) {
    const map = new Map();
    (Array.isArray(existing) ? existing : []).forEach((r) => { if (r && r.date) map.set(r.date, r); });
    incoming.forEach((r) => map.set(r.date, r));
    return Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
  }

  function initImporter() {
    const ta = document.getElementById("imp-paste-area");
    const btn = document.getElementById("imp-apply-btn");
    const msg = document.getElementById("imp-status");
    if (!ta || !btn) return;

    btn.addEventListener("click", () => {
      const rows = parseTableText(ta.value);
      if (rows.length === 0) {
        if (msg) msg.textContent = "未偵測到有效資料，格式請為「日期,收盤價」或 Excel 貼上兩欄。";
        return;
      }
      let existing = [];
      try { existing = JSON.parse(localStorage.getItem(HIST_KEY) || "[]"); } catch (_) {}
      const merged = mergeSeries(existing, rows);
      localStorage.setItem(HIST_KEY, JSON.stringify(merged));
      if (window.TWSTOCK_HIST && typeof window.TWSTOCK_HIST.render === "function") window.TWSTOCK_HIST.render();
      if (window.TWSTOCK_ADVISOR && typeof window.TWSTOCK_ADVISOR.render === "function") window.TWSTOCK_ADVISOR.render();
      if (msg) msg.textContent = `已匯入 ${rows.length} 筆（去重合併後共 ${merged.length} 筆）。`;
      ta.value = "";
    });
  }

  document.addEventListener("DOMContentLoaded", initImporter);
})();
