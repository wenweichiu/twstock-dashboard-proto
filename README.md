# 台股 / ETF 資料整理儀表板（原型）

> **重要聲明：僅供資料整理與紀錄，非投資建議。**

## 線上預覽
* **GitHub Pages**：https://wenweichiu.github.io/twstock-dashboard-proto/
* **GitHub Repo**：https://github.com/wenweichiu/twstock-dashboard-proto

## 功能模組
1. 總覽儀表板
2. 配息追蹤
3. 事件行事曆
4. 自訂提醒中心
5. 再平衡試算
6. 估值河流圖（示範）
7. 自選分組與筆記
8. 報表匯出與備份還原

## Edge 計算架構與本機備援（Cloudflare Worker）

為保護核心客觀統計邏輯並維持純前端、免登入的使用體驗，本專案採用 **Edge 優先＋本機備援** 的雙層架構：

* **Edge 核心端點**：`https://twstock-core-worker.wenweichiu1986.workers.dev/v1/analyze`（僅接受 `POST` JSON 請求）。
* **防護與限制**：
  * **CORS 來源白名單**：僅放行 `https://wenweichiu.github.io`（`ALLOWED_ORIGIN`）。
  * **Payload 大小限制**：單次上限 `262,144` bytes（`MAX_BODY_BYTES`），超限回傳 `413`。
  * **頻率限制（Rate Limit）**：`60 requests / 60s`（`RATE_LIMITER`），超限回傳 `429` 與 `Retry-After`。
  * **序列上限**：單次最多處理 `2,000` 筆有效日期收盤資料（`MAX_SERIES_POINTS`）。
* **前端接線與自動備援（`edge-client.js`）**：
  * 透過 `window.runObjectiveAnalysis(series, threshold)` 優先呼叫 Edge Worker，正常時回傳 `source: "edge-worker"`。
  * 當遇上**逾時（預設 6 秒）、離線、429 限流、413 超限或 403 來源阻擋**時，會自動退回本機計算並回傳 `source: "local-fallback"` 與 `fallback: true`，不中斷畫面操作。
* **隱私與合規底線**：
  * 所有持股與配息紀錄仍僅存於瀏覽器 `localStorage`（支援 CSV/JSON 匯出匯入），免登入、無帳密存取。
  * 僅提供客觀歷史統計與資料整理，不提供買賣訊號、目標價或投資建議。