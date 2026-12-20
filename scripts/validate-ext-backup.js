#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");

function isFinitePositive(val) {
  const n = Number(val);
  return Number.isFinite(n) && n > 0;
}

function validateHistorySeriesBlock(historySeries, errors, warnings, strict) {
  if (historySeries === undefined || historySeries === null) {
    const msg = "historySeries: 缺少欄位（對應 twstock_history_series_v1）";
    if (strict) errors.push(msg);
    else warnings.push(msg);
    return { valid: !strict, count: 0, validPoints: 0 };
  }

  if (!Array.isArray(historySeries)) {
    errors.push("historySeries: 必須為陣列");
    return { valid: false, count: 0, validPoints: 0 };
  }

  if (historySeries.length < 2) {
    errors.push(`historySeries: 筆數不足 2 筆（目前 ${historySeries.length} 筆）`);
    return { valid: false, count: historySeries.length, validPoints: 0 };
  }

  let validPoints = 0;
  let blockHasError = false;
  let prevDate = null;
  let outOfOrder = false;
  const seenDates = new Set();

  historySeries.forEach((row, idx) => {
    if (!row || typeof row !== "object") {
      errors.push(`historySeries[${idx}]: 必須為 { date, close } 物件`);
      blockHasError = true;
      return;
    }

    const dateStr = String(row.date || "").trim();
    if (!dateStr || !Number.isFinite(Date.parse(dateStr))) {
      errors.push(`historySeries[${idx}].date: 無效日期 (${String(row.date)})`);
      blockHasError = true;
    } else {
      if (seenDates.has(dateStr)) {
        warnings.push(`historySeries[${idx}].date: 重複日期 (${dateStr})`);
      } else {
        seenDates.add(dateStr);
      }
      if (prevDate !== null && dateStr.localeCompare(prevDate) < 0) {
        outOfOrder = true;
      }
      prevDate = dateStr;
    }

    if (!isFinitePositive(row.close)) {
      errors.push(`historySeries[${idx}].close: 必須為大於 0 的數字 (${String(row.close)})`);
      blockHasError = true;
    } else {
      validPoints += 1;
    }
  });

  if (outOfOrder) {
    warnings.push("historySeries: 日期未依升冪排序，建議還原前先排序");
  }

  return { valid: !blockHasError, count: historySeries.length, validPoints };
}

function validateBackupPayload(data, options = { strict: false }) {
  const errors = [];
  const warnings = [];
  const rows = [];

  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return { ok: false, errors: ["根節點必須為 JSON 物件"], warnings, rows };
  }

  // 1. constituents
  const cList = data.constituents;
  if (!Array.isArray(cList)) {
    const msg = "constituents: 必須為陣列";
    if (options.strict) errors.push(msg);
    else warnings.push(msg);
    rows.push({ block: "constituents", storageKey: "twstock_etf_constituents_v1", valid: !options.strict, detail: "missing" });
  } else {
    rows.push({ block: "constituents", storageKey: "twstock_etf_constituents_v1", valid: true, detail: `count=${cList.length}` });
  }

  // 2. benchmark
  const bm = data.benchmark;
  if (!bm || typeof bm !== "object") {
    const msg = "benchmark: 缺少物件";
    if (options.strict) errors.push(msg);
    else warnings.push(msg);
    rows.push({ block: "benchmark", storageKey: "twstock_benchmark_input_v1", valid: !options.strict, detail: "missing" });
  } else {
    rows.push({ block: "benchmark", storageKey: "twstock_benchmark_input_v1", valid: true, detail: "ok" });
  }

  // 3. closeSeries
  const cs = data.closeSeries;
  if (!Array.isArray(cs)) {
    const msg = "closeSeries: 必須為陣列";
    if (options.strict) errors.push(msg);
    else warnings.push(msg);
    rows.push({ block: "closeSeries", storageKey: "twstock_close_series_v1", valid: !options.strict, detail: "missing" });
  } else {
    rows.push({ block: "closeSeries", storageKey: "twstock_close_series_v1", valid: true, detail: `count=${cs.length}` });
  }

  // 4. historySeries
  const hRes = validateHistorySeriesBlock(data.historySeries, errors, warnings, options.strict);
  rows.push({
    block: "historySeries",
    storageKey: "twstock_history_series_v1",
    valid: hRes.valid,
    detail: `valid=${hRes.validPoints}/${hRes.count}`
  });

  return { ok: errors.length === 0, errors, warnings, rows };
}

function main() {
  const args = process.argv.slice(2);
  const strict = args.includes("--strict");
  const target = args.find((a) => !a.startsWith("--"));

  if (!target) {
    console.error("用法: node scripts/validate-ext-backup.js <backup.json> [--strict]");
    process.exit(2);
  }

  const fullPath = path.resolve(target);
  const raw = fs.readFileSync(fullPath, "utf8").replace(/^\uFEFF/, "");
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    console.error(`JSON 解析失敗: ${err.message}`);
    process.exit(1);
  }

  const res = validateBackupPayload(parsed, { strict });
  console.table(res.rows);

  if (res.warnings.length) {
    console.log("Warnings:");
    res.warnings.forEach((w) => console.log(" -", w));
  }
  if (res.errors.length) {
    console.error("Errors:");
    res.errors.forEach((e) => console.error(" -", e));
    process.exit(1);
  }
  console.log("備份驗證通過。");
}

if (require.main === module) {
  main();
}
