(function () {
  "use strict";
  const HIST_KEY = "twstock_history_series_v1";

  async function initLoader() {
    const sel = document.getElementById("mkt-symbol-select");
    const btn = document.getElementById("mkt-load-btn");
    const status = document.getElementById("mkt-load-status");
    if (!sel || !btn) return;

    try {
      const res = await fetch("./data/index.json");
      if (!res.ok) throw new Error("無法讀取 data/index.json");
      const idx = await res.json();
      const list = Array.isArray(idx.symbols) ? idx.symbols : [];
      sel.innerHTML = list.map((s) => `<option value="${s.file}">${s.name}</option>`).join("");
      if (status) status.textContent = `靜態資料更新日：${idx.updatedAt || "未標註"}`;
    } catch (e) {
      if (status) status.textContent = "載入清單失敗（本機 file:// 請改用 GitHub Pages 開啟）";
      return;
    }

    btn.addEventListener("click", async () => {
      const file = sel.value;
      if (!file) return;
      try {
        const res = await fetch(file);
        if (!res.ok) throw new Error("檔案讀取失敗");
        const arr = await res.json();
        if (!Array.isArray(arr) || arr.length < 2) throw new Error("資料不足 2 筆");
        localStorage.setItem(HIST_KEY, JSON.stringify(arr));
        if (window.TWSTOCK_HIST && typeof window.TWSTOCK_HIST.render === "function") window.TWSTOCK_HIST.render();
        if (window.TWSTOCK_ADVISOR && typeof window.TWSTOCK_ADVISOR.render === "function") window.TWSTOCK_ADVISOR.render();
        if (status) status.textContent = `已載入 ${arr.length} 筆收盤資料並更新圖表。`;
      } catch (e) {
        if (status) status.textContent = `載入失敗：${e.message}`;
      }
    });
  }

  document.addEventListener("DOMContentLoaded", initLoader);
})();
