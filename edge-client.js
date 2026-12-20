(function (global) {
  "use strict";

  const DEFAULT_ENDPOINT = "https://twstock-core-worker.wenweichiu1986.workers.dev/v1/analyze";
  const DEFAULT_TIMEOUT_MS = 6000;

  function normalizeSeriesLocal(raw, maxPoints = 2000) {
    if (!Array.isArray(raw)) return [];
    const map = new Map();
    for (const item of raw) {
      if (!item || typeof item !== "object") continue;
      const date = String(item.date || "").trim();
      const close = Number(item.close);
      if (!date || !Number.isFinite(Date.parse(date))) continue;
      if (!Number.isFinite(close) || close <= 0) continue;
      map.set(date, { date, close });
    }
    return Array.from(map.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-maxPoints);
  }

  function computeMetricsLocal(series) {
    const n = series.length;
    if (n < 2) return null;

    const returns = [];
    let upDays = 0;
    let downDays = 0;
    let flatDays = 0;

    for (let i = 1; i < n; i++) {
      const r = (series[i].close - series[i - 1].close) / series[i - 1].close;
      returns.push(r);
      if (r > 0) upDays++;
      else if (r < 0) downDays++;
      else flatDays++;
    }

    const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
    const variance =
      returns.reduce((acc, r) => acc + Math.pow(r - mean, 2), 0) /
      Math.max(1, returns.length - 1);
    const annVol = Math.sqrt(variance) * Math.sqrt(252) * 100;

    let peak = series[0].close;
    let peakDate = series[0].date;
    let maxDd = 0;
    let mddPeakDate = series[0].date;
    let mddTroughDate = series[0].date;
    const drawdowns = [];

    for (const pt of series) {
      if (pt.close >= peak) {
        peak = pt.close;
        peakDate = pt.date;
      }
      const dd = (pt.close - peak) / peak;
      drawdowns.push({ date: pt.date, dd: Number((dd * 100).toFixed(2)) });
      if (dd < maxDd) {
        maxDd = dd;
        mddPeakDate = peakDate;
        mddTroughDate = pt.date;
      }
    }

    const startPrice = series[0].close;
    const endPrice = series[n - 1].close;
    const totalReturn = ((endPrice - startPrice) / startPrice) * 100;

    return {
      count: n,
      startDate: series[0].date,
      endDate: series[n - 1].date,
      startPrice,
      endPrice,
      totalReturn: Number(totalReturn.toFixed(2)),
      annVol: Number(annVol.toFixed(2)),
      maxDdPct: Number((maxDd * 100).toFixed(2)),
      mddPeakDate,
      mddTroughDate,
      recovered: endPrice >= peak,
      upPct: Number(((upDays / returns.length) * 100).toFixed(1)),
      downPct: Number(((downDays / returns.length) * 100).toFixed(1)),
      flatPct: Number(((flatDays / returns.length) * 100).toFixed(1)),
      drawdowns
    };
  }

  function buildFindingsLocal(metrics, threshold) {
    const findings = [];
    if (!metrics) {
      return [{ level: "warn", title: "歷史序列不足", detail: "至少需要 2 筆有效收盤資料。" }];
    }
    if (metrics.count < 20) {
      findings.push({ level: "warn", title: "樣本極短", detail: `僅 ${metrics.count} 個交易日，統計僅供測試。` });
    } else if (metrics.count < 60) {
      findings.push({ level: "info", title: "短樣本提醒", detail: `目前 ${metrics.count} 個交易日，建議搭配較長區間對照。` });
    }
    findings.push({
      level: "info",
      title: "客觀波動與回撤摘要",
      detail: `年化波動度 ${metrics.annVol}%、最大回撤 ${metrics.maxDdPct}%（${metrics.recovered ? "已收復" : "未收復"}）。`
    });
    findings.push({
      level: "action",
      title: "集中度檢核門檻",
      detail: `目前設定門檻為 ${threshold}%；正式對帳前請先匯出 JSON 備份（僅供統計，非投資建議）。`
    });
    return findings;
  }

  async function analyzeSeriesWithEdge(input = {}, options = {}) {
    const endpoint = options.endpoint || DEFAULT_ENDPOINT;
    const timeoutMs = Number(options.timeoutMs || DEFAULT_TIMEOUT_MS);
    const threshold = Math.min(100, Math.max(5, Number(input.threshold) || 25));
    const series = normalizeSeriesLocal(input.series, Number(options.maxPoints || 2000));

    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ threshold, series }),
        signal: controller ? controller.signal : undefined
      });

      const payload = await response.json().catch(() => null);
      if (response.ok && payload && payload.ok && payload.metrics) {
        return {
          ok: true,
          source: "edge-worker",
          fallback: false,
          status: response.status,
          metrics: payload.metrics,
          findings: Array.isArray(payload.findings) ? payload.findings : buildFindingsLocal(payload.metrics, threshold)
        };
      }

      const reason =
        response.status === 429
          ? "rate_limited"
          : response.status === 413
            ? "payload_too_large"
            : response.status === 403
              ? "forbidden_origin"
              : `http_${response.status}`;

      return buildLocalFallbackResult(series, threshold, reason, response.status);
    } catch (err) {
      const reason = err && err.name === "AbortError" ? "timeout" : "network_or_offline";
      return buildLocalFallbackResult(series, threshold, reason, 0);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function buildLocalFallbackResult(series, threshold, reason, status) {
    const metrics = computeMetricsLocal(series);
    const findings = buildFindingsLocal(metrics, threshold);
    const reasonMap = {
      timeout: "Edge 逾時，已改用本機統計備援",
      rate_limited: "請求過於頻繁（429），已改用本機統計備援",
      payload_too_large: "序列超出單次上限（413），已改用本機統計備援",
      forbidden_origin: "來源網域未放行（403），已改用本機統計備援",
      network_or_offline: "無法連線至 Edge，已改用本機統計備援"
    };

    return {
      ok: Boolean(metrics),
      source: "local-fallback",
      fallback: true,
      reason,
      status,
      notice: reasonMap[reason] || `Edge 異常（${reason}），已改用本機統計備援`,
      metrics,
      findings
    };
  }

  global.TwStockEdgeClient = {
    endpoint: DEFAULT_ENDPOINT,
    analyze: analyzeSeriesWithEdge,
    normalizeSeriesLocal,
    computeMetricsLocal
  };
})(window);