(function () {
  "use strict";
  const SYNC_KEYS = [
    "twstock_history_series_v1",
    "twstock_advisor_conc_threshold_v1",
    "twstock_cashflow_v1"
  ];

  function encodeData(obj) {
    const json = JSON.stringify(obj);
    const bytes = new TextEncoder().encode(json);
    let bin = "";
    bytes.forEach((b) => { bin += String.fromCharCode(b); });
    return btoa(bin);
  }

  function decodeData(b64) {
    const bin = atob(String(b64 || "").trim());
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  }

  function initSync() {
    const expBtn = document.getElementById("sync-export-btn");
    const impBtn = document.getElementById("sync-import-btn");
    const box = document.getElementById("sync-code-box");
    const msg = document.getElementById("sync-status");
    if (!expBtn || !impBtn || !box) return;

    expBtn.addEventListener("click", () => {
      const payload = { v: 1, ts: new Date().toISOString(), data: {} };
      SYNC_KEYS.forEach((k) => {
        const raw = localStorage.getItem(k);
        if (raw !== null) payload.data[k] = raw;
      });
      box.value = encodeData(payload);
      box.select();
      if (msg) msg.textContent = "已產生同步碼，複製貼到另一台裝置還原即可。";
    });

    impBtn.addEventListener("click", () => {
      try {
        const payload = decodeData(box.value);
        if (!payload || typeof payload.data !== "object") throw new Error("格式無效");
        let count = 0;
        SYNC_KEYS.forEach((k) => {
          if (typeof payload.data[k] === "string") {
            localStorage.setItem(k, payload.data[k]);
            count++;
          }
        });
        if (window.TWSTOCK_HIST && typeof window.TWSTOCK_HIST.render === "function") window.TWSTOCK_HIST.render();
        if (window.TWSTOCK_ADVISOR && typeof window.TWSTOCK_ADVISOR.render === "function") window.TWSTOCK_ADVISOR.render();
        if (msg) msg.textContent = `已還原 ${count} 項本機設定與資料（重新整理頁面後完整套用）。`;
      } catch (e) {
        if (msg) msg.textContent = `還原失敗：${e.message}`;
      }
    });
  }

  document.addEventListener("DOMContentLoaded", initSync);
})();
