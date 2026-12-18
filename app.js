const STORAGE_KEY = 'twstock_dashboard_proto_v1';
const TODAY = new Date();
const TODAY_STR = fmtDate(TODAY);

const DEMO_CASH = 150000;
const DEMO_HOLDINGS = [
  { ticker: 'DEMO1', name: '範例高息 ETF', sector: 'ETF', shares: 5000, price: 42.5, changePct: 1.8 },
  { ticker: 'DEMO2', name: '範例半導體', sector: '半導體', shares: 2000, price: 118.0, changePct: -3.2 },
  { ticker: 'DEMO3', name: '範例金融控', sector: '金融', shares: 4000, price: 63.2, changePct: 0.5 }
];
const DEMO_DIVIDENDS = [
  { id: 'demo-d1', ticker: 'DEMO1', name: '範例高息 ETF', exDate: offsetDate(-15), payDate: offsetDate(10), perShare: 0.55, shares: 5000, actualAmount: null, reinvested: false, note: '範例資料，測試逗號,與"引號"' },
  { id: 'demo-d2', ticker: 'DEMO2', name: '範例半導體', exDate: offsetDate(-60), payDate: offsetDate(-25), perShare: 2.5, shares: 2000, actualAmount: 4990, reinvested: true, note: '範例已入帳紀錄' },
  { id: 'demo-d3', ticker: 'DEMO3', name: '範例金融控', exDate: offsetDate(12), payDate: offsetDate(35), perShare: 1.2, shares: 4000, actualAmount: null, reinvested: false, note: '範例待除息紀錄' }
];
const DEMO_EXTRA_EVENTS = [
  { date: offsetDate(5), type: 'rev', ticker: 'DEMO2', title: '範例月營收公布（虛構）' },
  { date: offsetDate(18), type: 'news', ticker: 'DEMO3', title: '範例重大訊息公告（虛構）' },
  { date: offsetDate(-3), type: 'rev', ticker: 'DEMO1', title: '範例月報更新（虛構）' }
];
const DEMO_VALUATION = {
  DEMO1: { name: '範例高息 ETF', currentPe: 14.2, months: ['1月','2月','3月','4月','5月','6月','7月','8月','9月','10月','11月','12月'], p10: 10.5, p25: 12.0, p50: 13.8, p75: 15.6, p90: 17.5, series: [12.8,13.1,13.5,14.0,13.7,14.4,15.0,14.8,14.1,13.6,13.9,14.2] },
  DEMO2: { name: '範例半導體', currentPe: 21.8, months: ['1月','2月','3月','4月','5月','6月','7月','8月','9月','10月','11月','12月'], p10: 14.0, p25: 16.5, p50: 19.5, p75: 22.8, p90: 26.0, series: [17.2,18.0,18.9,20.1,21.5,22.4,23.1,22.0,21.2,20.5,21.1,21.8] },
  DEMO3: { name: '範例金融控', currentPe: 11.4, months: ['1月','2月','3月','4月','5月','6月','7月','8月','9月','10月','11月','12月'], p10: 9.0, p25: 10.2, p50: 11.6, p75: 13.0, p90: 14.5, series: [10.4,10.8,11.0,11.2,11.5,11.9,12.1,11.7,11.3,11.0,11.2,11.4] }
};

let state = loadState();
let calYear = TODAY.getFullYear();
let calMonth = TODAY.getMonth();
let calSelectedDate = TODAY_STR;

function defaultState() {
  return {
    mode: 'real', cash: 0, holdings: [], dividends: [], alerts: [], alertInbox: [],
    rebalanceTargets: { DEMO1: 34, DEMO2: 33, DEMO3: 33 },
    groups: [{ id: 'g-default', name: '核心觀察', tickers: ['DEMO1', 'DEMO2'], tags: ['範例'], note: '可自由編輯分組與筆記。' }],
    checklist: [{ id: 'c1', text: '核對本月除息日與領息日紀錄', done: false }, { id: 'c2', text: '定期備份全部資料 JSON', done: false }]
  };
}
function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? { ...defaultState(), ...JSON.parse(raw) } : defaultState();
  } catch (e) { return defaultState(); }
}
function saveState() { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
function fmtDate(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
function offsetDate(days) { return fmtDate(new Date(TODAY.getFullYear(), TODAY.getMonth(), TODAY.getDate() + days)); }
function fmtMoney(n) { return 'NT$ ' + Math.round(Number(n) || 0).toLocaleString('zh-TW'); }
function escHtml(str) { return String(str ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function csvCell(val) { const s = String(val ?? ''); return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
function downloadBlob(content, filename, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url);
}
function getDividendStatus(item, refDateStr = TODAY_STR) {
  if (refDateStr < item.exDate) return '待除息';
  if (refDateStr < item.payDate) return '待入帳';
  return '已入帳';
}
function getActiveCash() { return state.mode === 'demo' ? DEMO_CASH : Number(state.cash) || 0; }
function getActiveHoldings() { return state.mode === 'demo' ? DEMO_HOLDINGS : state.holdings; }
function getActiveDividends() { return state.mode === 'demo' ? DEMO_DIVIDENDS : state.dividends; }

document.getElementById('mainTabs').addEventListener('click', (e) => {
  if (e.target.tagName !== 'BUTTON') return;
  const tab = e.target.dataset.tab;
  document.querySelectorAll('#mainTabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('active', p.id === 'tab-' + tab));
});

function setMode(mode) { state.mode = mode; saveState(); renderAll(); }
function renderAll() {
  document.getElementById('modeRealBtn').classList.toggle('active', state.mode === 'real');
  document.getElementById('modeDemoBtn').classList.toggle('active', state.mode === 'demo');
  renderOverview(); renderDividends(); renderCalendar(); renderAlerts(); renderRebalance(); renderValuation(); renderNotes();
}

function renderOverview() {
  const holdings = getActiveHoldings(), cash = getActiveCash(), divs = getActiveDividends(), isDemo = state.mode === 'demo';
  document.getElementById('overviewBanner').innerHTML = isDemo
    ? '<div class="notice notice-warn">目前檢視：<strong>範例資料</strong>（DEMO1、DEMO2、DEMO3，皆為虛構）。切換至「真實紀錄」可檢視不含範例的個人資料。</div>'
    : '<div class="notice notice-info">目前檢視：<strong>真實紀錄</strong>（不含任何 DEMO 範例資料）。</div>';
  const stockValue = holdings.reduce((s, h) => s + (h.shares * h.price), 0);
  const totalAssets = stockValue + cash;
  const cashRatio = totalAssets > 0 ? (cash / totalAssets) * 100 : 0;
  const thisMonth = TODAY_STR.slice(0, 7), thisYear = TODAY_STR.slice(0, 4);
  const monthEstDiv = divs.filter(d => d.payDate && d.payDate.slice(0, 7) === thisMonth).reduce((s, d) => s + (d.perShare * d.shares), 0);
  const yearPaidDiv = divs.filter(d => d.payDate && d.payDate.slice(0, 4) === thisYear && getDividendStatus(d) === '已入帳')
    .reduce((s, d) => s + (d.actualAmount != null && d.actualAmount !== '' ? Number(d.actualAmount) : d.perShare * d.shares), 0);
  const end30 = offsetDate(30);
  const next30Count = getAllCalendarEvents().filter(ev => ev.date >= TODAY_STR && ev.date <= end30).length;
  document.getElementById('overviewKpis').innerHTML = `
    <div class="kpi"><div class="label">總資產</div><div class="value">${fmtMoney(totalAssets)}</div><div class="sub">持股 ${fmtMoney(stockValue)}</div></div>
    <div class="kpi"><div class="label">現金比例</div><div class="value">${cashRatio.toFixed(1)}%</div><div class="sub">${fmtMoney(cash)}</div></div>
    <div class="kpi"><div class="label">持股檔數</div><div class="value">${holdings.length} 檔</div><div class="sub">${isDemo ? '範例資料' : '真實紀錄'}</div></div>
    <div class="kpi"><div class="label">本月預估配息</div><div class="value">${fmtMoney(monthEstDiv)}</div><div class="sub">${thisMonth}</div></div>
    <div class="kpi"><div class="label">本年已入帳配息</div><div class="value">${fmtMoney(yearPaidDiv)}</div><div class="sub">${thisYear} 年</div></div>
    <div class="kpi"><div class="label">未來 30 天事件數</div><div class="value">${next30Count} 件</div><div class="sub">含配息與行事曆事件</div></div>`;
  const tickerItems = holdings.map(h => ({ label: h.ticker, value: h.shares * h.price }));
  if (cash > 0) tickerItems.push({ label: '現金', value: cash });
  document.getElementById('chartByTicker').innerHTML = renderBarChartSvg(tickerItems, totalAssets);
  const sectorMap = {};
  holdings.forEach(h => { const sec = h.sector || '未分類'; sectorMap[sec] = (sectorMap[sec] || 0) + (h.shares * h.price); });
  if (cash > 0) sectorMap['現金'] = cash;
  document.getElementById('chartBySector').innerHTML = renderBarChartSvg(Object.entries(sectorMap).map(([label, value]) => ({ label, value })), totalAssets);
  if (holdings.length === 0 || totalAssets === 0) {
    document.getElementById('largestHoldingInfo').innerHTML = '<div class="empty">尚無持股資料。</div>';
  } else {
    const top = [...holdings].sort((a, b) => (b.shares * b.price) - (a.shares * a.price))[0];
    const topVal = top.shares * top.price;
    document.getElementById('largestHoldingInfo').innerHTML = `最大持股為 <strong>${escHtml(top.ticker)} ${escHtml(top.name)}</strong>，市值 ${fmtMoney(topVal)}，占總資產 <strong>${((topVal / totalAssets) * 100).toFixed(1)}%</strong>。`;
  }
  document.getElementById('realHoldingEditorCard').style.display = isDemo ? 'none' : 'block';
  document.getElementById('cashInput').value = state.cash;
  document.getElementById('holdingListWrap').innerHTML = state.holdings.length === 0
    ? '<div class="empty">尚無真實持股紀錄，請由上方表單新增。</div>'
    : `<table><thead><tr><th>代號</th><th>名稱</th><th>產業</th><th class="num">股數</th><th class="num">單價</th><th class="num">市值</th><th>操作</th></tr></thead><tbody>${state.holdings.map((h, i) => `<tr><td>${escHtml(h.ticker)}</td><td>${escHtml(h.name)}</td><td>${escHtml(h.sector || '未分類')}</td><td class="num">${Number(h.shares).toLocaleString('zh-TW')}</td><td class="num">${Number(h.price).toFixed(2)}</td><td class="num">${fmtMoney(h.shares * h.price)}</td><td><button class="btn btn-danger btn-sm" type="button" onclick="deleteHolding(${i})">刪除</button></td></tr>`).join('')}</tbody></table>`;
}

function renderBarChartSvg(items, total) {
  if (!items.length || total <= 0) return '<div class="empty">尚無資料可繪製圖表。</div>';
  const sorted = [...items].sort((a, b) => b.value - a.value);
  const w = 460, rowH = 30, h = sorted.length * rowH + 16, labelW = 90, barMaxW = 240;
  return `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="資產配置長條圖">${sorted.map((it, i) => {
    const pct = (it.value / total) * 100, bw = Math.max(2, (pct / 100) * barMaxW), y = 10 + i * rowH;
    const color = i === 0 ? '#0b2545' : (i === 1 ? '#134074' : (i === 2 ? '#1d6fa5' : '#64748b'));
    return `<text x="${labelW - 8}" y="${y + 16}" text-anchor="end" font-size="12" fill="#1c2430">${escHtml(it.label)}</text><rect x="${labelW}" y="${y + 3}" width="${bw.toFixed(1)}" height="18" rx="4" fill="${color}" /><text x="${labelW + bw + 6}" y="${y + 16}" font-size="11" fill="#334155">${pct.toFixed(1)}% (${Math.round(it.value).toLocaleString('zh-TW')})</text>`;
  }).join('')}</svg>`;
}

function saveHolding(e) {
  e.preventDefault();
  const ticker = document.getElementById('hTicker').value.trim().toUpperCase();
  const rec = { ticker, name: document.getElementById('hName').value.trim(), sector: document.getElementById('hSector').value.trim() || '未分類', shares: Number(document.getElementById('hShares').value), price: Number(document.getElementById('hPrice').value), changePct: 0 };
  const idx = state.holdings.findIndex(h => h.ticker === ticker);
  if (idx >= 0) state.holdings[idx] = rec; else state.holdings.push(rec);
  saveState(); e.target.reset(); renderAll();
}
function deleteHolding(idx) { state.holdings.splice(idx, 1); saveState(); renderAll(); }
function saveCash() { state.cash = Math.max(0, Number(document.getElementById('cashInput').value) || 0); saveState(); renderAll(); }

function renderDividends() {
  const isDemo = state.mode === 'demo';
  document.getElementById('divModeBadge').innerHTML = isDemo ? '<span class="badge badge-demo">檢視範例（唯讀）</span>' : '<span class="badge badge-real">真實紀錄</span>';
  const q = document.getElementById('divSearch').value.trim().toLowerCase(), stFilter = document.getElementById('divStatusFilter').value;
  let list = getActiveDividends().map(d => ({ ...d, estAmount: d.perShare * d.shares, status: getDividendStatus(d) }));
  if (q) list = list.filter(d => (d.ticker || '').toLowerCase().includes(q) || (d.name || '').toLowerCase().includes(q) || (d.note || '').toLowerCase().includes(q));
  if (stFilter !== 'all') list = list.filter(d => d.status === stFilter);
  const container = document.getElementById('divListContainer');
  if (list.length === 0) { container.innerHTML = '<div class="empty">目前沒有符合條件的配息紀錄。</div>'; return; }
  const groups = {};
  list.sort((a, b) => (b.payDate || '').localeCompare(a.payDate || ''));
  list.forEach(d => { const ym = (d.payDate || '未定').slice(0, 7); (groups[ym] = groups[ym] || []).push(d); });
  container.innerHTML = Object.entries(groups).map(([ym, rows]) => {
    const sumEst = rows.reduce((s, r) => s + r.estAmount, 0);
    return `<div class="month-group-title"><span>領息月份：${escHtml(ym)}</span><span>預估小計：${fmtMoney(sumEst)}</span></div><div class="table-wrap"><table><thead><tr><th>代號</th><th>名稱</th><th>除息日</th><th>領息日</th><th class="num">每股</th><th class="num">股數</th><th class="num">預估金額</th><th class="num">實際入帳</th><th>狀態</th><th>再投入</th><th>備註</th><th>操作</th></tr></thead><tbody>${rows.map(r => {
      const badgeCls = r.status === '已入帳' ? 'badge-real' : (r.status === '待入帳' ? 'badge-info' : 'badge-demo');
      const ops = isDemo ? '<span class="muted">範例</span>' : `<button class="btn btn-secondary btn-sm" type="button" onclick="editDividend('${r.id}')">編輯</button> <button class="btn btn-danger btn-sm" type="button" onclick="deleteDividend('${r.id}')">刪除</button>`;
      return `<tr><td>${escHtml(r.ticker)}</td><td>${escHtml(r.name)}</td><td>${escHtml(r.exDate)}</td><td>${escHtml(r.payDate)}</td><td class="num">${Number(r.perShare).toFixed(4)}</td><td class="num">${Number(r.shares).toLocaleString('zh-TW')}</td><td class="num">${fmtMoney(r.estAmount)}</td><td class="num">${r.actualAmount != null && r.actualAmount !== '' ? fmtMoney(r.actualAmount) : '-'}</td><td><span class="badge ${badgeCls}">${r.status}</span></td><td>${r.reinvested ? '是' : '否'}</td><td>${escHtml(r.note)}</td><td>${ops}</td></tr>`;
    }).join('')}</tbody></table></div>`;
  }).join('');
}
function saveDividend(e) {
  e.preventDefault();
  if (state.mode === 'demo') { alert('目前為範例資料唯讀模式，請先切換至「真實紀錄」再新增。'); return; }
  const id = document.getElementById('dId').value || ('div-' + Date.now());
  const actualRaw = document.getElementById('dActual').value.trim();
  const rec = { id, ticker: document.getElementById('dTicker').value.trim().toUpperCase(), name: document.getElementById('dName').value.trim(), exDate: document.getElementById('dExDate').value, payDate: document.getElementById('dPayDate').value, perShare: Number(document.getElementById('dPerShare').value), shares: Number(document.getElementById('dShares').value), actualAmount: actualRaw === '' ? null : Number(actualRaw), reinvested: document.getElementById('dReinvest').value === 'true', note: document.getElementById('dNote').value.trim() };
  const idx = state.dividends.findIndex(d => d.id === id);
  if (idx >= 0) state.dividends[idx] = rec; else state.dividends.push(rec);
  saveState(); resetDivForm(); renderAll();
}
function editDividend(id) {
  const rec = state.dividends.find(d => d.id === id); if (!rec) return;
  document.getElementById('dId').value = rec.id; document.getElementById('dTicker').value = rec.ticker; document.getElementById('dName').value = rec.name;
  document.getElementById('dExDate').value = rec.exDate; document.getElementById('dPayDate').value = rec.payDate; document.getElementById('dPerShare').value = rec.perShare;
  document.getElementById('dShares').value = rec.shares; document.getElementById('dActual').value = rec.actualAmount ?? '';
  document.getElementById('dReinvest').value = String(!!rec.reinvested); document.getElementById('dNote').value = rec.note || '';
}
function deleteDividend(id) { state.dividends = state.dividends.filter(d => d.id !== id); saveState(); renderAll(); }
function resetDivForm() { document.getElementById('divForm').reset(); document.getElementById('dId').value = ''; }

function getAllCalendarEvents() {
  const events = [];
  getActiveDividends().forEach(d => {
    if (d.exDate) events.push({ date: d.exDate, type: 'ex', ticker: d.ticker, title: `${d.ticker} 除息（每股 ${d.perShare}）` });
    if (d.payDate) events.push({ date: d.payDate, type: 'pay', ticker: d.ticker, title: `${d.ticker} 領息` });
  });
  DEMO_EXTRA_EVENTS.forEach(ev => events.push(ev));
  return events;
}
function changeCalMonth(delta) { calMonth += delta; if (calMonth < 0) { calMonth = 11; calYear -= 1; } if (calMonth > 11) { calMonth = 0; calYear += 1; } renderCalendar(); }
function selectCalDate(dateStr) { calSelectedDate = dateStr; renderCalendar(); }
function renderCalendar() {
  document.getElementById('calMonthLabel').textContent = `${calYear} 年 ${calMonth + 1} 月`;
  const firstDay = new Date(calYear, calMonth, 1), startDow = firstDay.getDay(), daysInMonth = new Date(calYear, calMonth + 1, 0).getDate(), prevDays = new Date(calYear, calMonth, 0).getDate();
  const events = getAllCalendarEvents();
  let html = ['日','一','二','三','四','五','六'].map(d => `<div class="cal-dow">${d}</div>`).join('');
  const totalCells = Math.ceil((startDow + daysInMonth) / 7) * 7;
  for (let i = 0; i < totalCells; i++) {
    let dNum, dDate, other = false;
    if (i < startDow) { dNum = prevDays - startDow + 1 + i; dDate = new Date(calYear, calMonth - 1, dNum); other = true; }
    else if (i >= startDow + daysInMonth) { dNum = i - (startDow + daysInMonth) + 1; dDate = new Date(calYear, calMonth + 1, dNum); other = true; }
    else { dNum = i - startDow + 1; dDate = new Date(calYear, calMonth, dNum); }
    const ds = fmtDate(dDate), dayEvents = events.filter(ev => ev.date === ds);
    const dots = dayEvents.slice(0, 2).map(ev => `<div class="cal-dot ${ev.type === 'ex' ? 'ev-ex' : (ev.type === 'pay' ? 'ev-pay' : (ev.type === 'rev' ? 'ev-rev' : 'ev-news'))}">${escHtml(ev.ticker)}</div>`).join('') + (dayEvents.length > 2 ? `<div class="muted">+${dayEvents.length - 2}</div>` : '');
    html += `<div class="cal-day ${other ? 'other-month' : ''} ${ds === TODAY_STR ? 'today' : ''} ${ds === calSelectedDate ? 'selected' : ''}" onclick="selectCalDate('${ds}')"><div class="cal-num">${dNum}</div>${dots}</div>`;
  }
  document.getElementById('calendarGrid').innerHTML = html;
  const selEvents = events.filter(ev => ev.date === calSelectedDate), typeLabel = { ex: '除息日', pay: '領息日', rev: '月營收公布', news: '重大訊息' };
  document.getElementById('calSelectedTitle').textContent = `${calSelectedDate} 事件清單`;
  document.getElementById('calSelectedList').innerHTML = selEvents.length === 0 ? '<div class="empty">當日無事件紀錄。</div>' : `<ul>${selEvents.map(ev => `<li><strong>[${typeLabel[ev.type]}]</strong> ${escHtml(ev.title)}</li>`).join('')}</ul>`;
}

function saveAlertRule(e) {
  e.preventDefault();
  state.alerts.push({ id: 'ar-' + Date.now(), ticker: document.getElementById('aTicker').value, type: document.getElementById('aType').value, threshold: Number(document.getElementById('aThreshold').value) });
  saveState(); e.target.reset(); renderAlerts();
}
function deleteAlertRule(id) { state.alerts = state.alerts.filter(a => a.id !== id); saveState(); renderAlerts(); }
function runAlertSimulation() {
  const nowStr = new Date().toLocaleString('zh-TW'), triggered = [];
  state.alerts.forEach(rule => {
    const h = DEMO_HOLDINGS.find(x => x.ticker === rule.ticker); if (!h) return;
    if (rule.type === 'price_above' && h.price > rule.threshold) triggered.push(`${nowStr}｜${rule.ticker} 範例價 ${h.price} 高於設定值 ${rule.threshold}（條件觸發）`);
    else if (rule.type === 'price_below' && h.price < rule.threshold) triggered.push(`${nowStr}｜${rule.ticker} 範例價 ${h.price} 低於設定值 ${rule.threshold}（條件觸發）`);
    else if (rule.type === 'pct_move' && Math.abs(h.changePct) >= rule.threshold) triggered.push(`${nowStr}｜${rule.ticker} 範例漲跌幅 ${h.changePct}% 達設定門檻 ${rule.threshold}%（條件觸發）`);
    else if (rule.type === 'ex_div_days') {
      const ex = DEMO_DIVIDENDS.find(d => d.ticker === rule.ticker && d.exDate >= TODAY_STR);
      if (ex) { const diff = Math.round((new Date(ex.exDate) - new Date(TODAY_STR)) / 86400000); if (diff >= 0 && diff <= rule.threshold) triggered.push(`${nowStr}｜${rule.ticker} 距離除息日 ${ex.exDate} 尚有 ${diff} 天（符合 <= ${rule.threshold} 天條件）`); }
    }
  });
  if (triggered.length === 0) state.alertInbox.unshift(`${nowStr}｜模擬檢查完成，無條件觸發。`);
  else triggered.forEach(msg => state.alertInbox.unshift(msg));
  state.alertInbox = state.alertInbox.slice(0, 30); saveState(); renderAlerts();
}
function renderAlerts() {
  const typeText = { price_above: '價格高於', price_below: '價格低於', pct_move: '單日漲跌幅達 (%)', ex_div_days: '除息日前 (天)' };
  document.getElementById('alertRulesList').innerHTML = state.alerts.length === 0 ? '<div class="empty">尚無提醒條件。</div>' : `<table><thead><tr><th>代號</th><th>條件</th><th class="num">門檻</th><th>操作</th></tr></thead><tbody>${state.alerts.map(a => `<tr><td>${escHtml(a.ticker)}</td><td>${typeText[a.type]}</td><td class="num">${a.threshold}</td><td><button class="btn btn-danger btn-sm" type="button" onclick="deleteAlertRule('${a.id}')">刪除</button></td></tr>`).join('')}</tbody></table>`;
  document.getElementById('alertInboxList').innerHTML = state.alertInbox.length === 0 ? '<div class="empty">尚無觸發紀錄，請點選「立即執行範例模擬檢查」。</div>' : `<ul style="padding-left:18px;margin:0;">${state.alertInbox.map(m => `<li style="margin-bottom:6px;font-size:13px;">${escHtml(m)}</li>`).join('')}</ul>`;
}

function renderRebalance() {
  const holdings = state.mode === 'demo' ? DEMO_HOLDINGS : (state.holdings.length ? state.holdings : DEMO_HOLDINGS);
  const totalVal = holdings.reduce((s, h) => s + (h.shares * h.price), 0);
  const sumTarget = holdings.reduce((s, h) => s + (Number(state.rebalanceTargets[h.ticker]) || 0), 0);
  document.getElementById('rebalanceWarning').innerHTML = Math.abs(sumTarget - 100) > 0.01
    ? `<div class="notice notice-warn">提醒：目標配置總和目前為 <strong>${sumTarget.toFixed(1)}%</strong>，不等於 100%。</div>`
    : `<div class="notice notice-info">目標配置總和為 <strong>100.0%</strong>（純算術試算，非投資建議）。</div>`;
  document.getElementById('rebalanceTableWrap').innerHTML = `<table><thead><tr><th>代號</th><th>名稱</th><th class="num">目前市值</th><th class="num">目前占比</th><th class="num">目標配置 %</th><th class="num">偏離 %</th><th class="num">需增減金額</th></tr></thead><tbody>${holdings.map(h => {
    const val = h.shares * h.price, curPct = totalVal > 0 ? (val / totalVal) * 100 : 0, tgtPct = Number(state.rebalanceTargets[h.ticker]) || 0, diffPct = tgtPct - curPct, diffAmt = (diffPct / 100) * totalVal;
    return `<tr><td>${escHtml(h.ticker)}</td><td>${escHtml(h.name)}</td><td class="num">${fmtMoney(val)}</td><td class="num">${curPct.toFixed(1)}%</td><td class="num"><input type="number" step="0.1" min="0" max="100" value="${tgtPct}" style="width:80px;text-align:right;" onchange="updateRebalanceTarget('${escHtml(h.ticker)}', this.value)"> %</td><td class="num">${diffPct >= 0 ? '+' : ''}${diffPct.toFixed(1)}%</td><td class="num">${diffAmt >= 0 ? '+' : '-'}${fmtMoney(Math.abs(diffAmt))}</td></tr>`;
  }).join('')}</tbody><tfoot><tr><th colspan="2">合計</th><th class="num">${fmtMoney(totalVal)}</th><th class="num">100.0%</th><th class="num">${sumTarget.toFixed(1)}%</th><th class="num">-</th><th class="num">-</th></tr></tfoot></table>`;
}
function updateRebalanceTarget(ticker, val) { state.rebalanceTargets[ticker] = Math.max(0, Number(val) || 0); saveState(); renderRebalance(); }
function resetRebalanceTargets() {
  const holdings = state.mode === 'demo' ? DEMO_HOLDINGS : (state.holdings.length ? state.holdings : DEMO_HOLDINGS), avg = Number((100 / holdings.length).toFixed(1));
  holdings.forEach((h, i) => { state.rebalanceTargets[h.ticker] = i === holdings.length - 1 ? Number((100 - avg * (holdings.length - 1)).toFixed(1)) : avg; });
  saveState(); renderRebalance();
}

function renderValuation() {
  const ticker = document.getElementById('valTicker').value, d = DEMO_VALUATION[ticker];
  const w = 700, h = 260, padL = 48, padR = 64, padT = 20, padB = 34, chartW = w - padL - padR, chartH = h - padT - padB;
  const minY = Math.floor(d.p10 - 1.5), maxY = Math.ceil(d.p90 + 1.5);
  const yOf = v => padT + ((maxY - v) / (maxY - minY)) * chartH, xOf = i => padL + (i / (d.months.length - 1)) * chartW;
  const bands = [{ name: 'P90', val: d.p90, color: '#ef4444' }, { name: 'P75', val: d.p75, color: '#f59e0b' }, { name: 'P50', val: d.p50, color: '#10b981' }, { name: 'P25', val: d.p25, color: '#3b82f6' }, { name: 'P10', val: d.p10, color: '#6366f1' }];
  const pts = d.series.map((v, i) => `${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`).join(' '), lastX = xOf(d.series.length - 1), lastY = yOf(d.currentPe);
  document.getElementById('valuationChart').innerHTML = `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="本益比估值河流圖示範">
    <rect x="${padL}" y="${yOf(d.p90)}" width="${chartW}" height="${yOf(d.p75) - yOf(d.p90)}" fill="#fee2e2" opacity="0.65"/>
    <rect x="${padL}" y="${yOf(d.p75)}" width="${chartW}" height="${yOf(d.p50) - yOf(d.p75)}" fill="#fef3c7" opacity="0.65"/>
    <rect x="${padL}" y="${yOf(d.p50)}" width="${chartW}" height="${yOf(d.p25) - yOf(d.p50)}" fill="#dcfce7" opacity="0.65"/>
    <rect x="${padL}" y="${yOf(d.p25)}" width="${chartW}" height="${yOf(d.p10) - yOf(d.p25)}" fill="#dbeafe" opacity="0.65"/>
    ${bands.map(b => `<line x1="${padL}" y1="${yOf(b.val)}" x2="${padL + chartW}" y2="${yOf(b.val)}" stroke="${b.color}" stroke-dasharray="4 3" stroke-width="1.2"/><text x="${padL + chartW + 6}" y="${yOf(b.val) + 4}" font-size="11" fill="${b.color}" font-weight="600">${b.name} ${b.val}</text>`).join('')}
    <polyline points="${pts}" fill="none" stroke="#0b2545" stroke-width="2.5"/>
    <circle cx="${lastX}" cy="${lastY}" r="5" fill="#0b2545" stroke="#fff" stroke-width="1.5"/>
    <text x="${lastX - 8}" y="${lastY - 10}" text-anchor="end" font-size="12" font-weight="700" fill="#0b2545">目前 ${d.currentPe}</text>
    ${d.months.map((m, i) => `<text x="${xOf(i)}" y="${h - 10}" text-anchor="middle" font-size="11" fill="#475569">${m}</text>`).join('')}
  </svg>`;
  document.getElementById('valuationCaption').textContent = `範例數據說明：${ticker}（${d.name}）目前虛構示範本益比為 ${d.currentPe}，P10/P25/P50/P75/P90 分別為 ${d.p10} / ${d.p25} / ${d.p50} / ${d.p75} / ${d.p90}。本圖僅供功能示範，非估值結論。`;
}

function addGroup(e) { e.preventDefault(); const name = document.getElementById('newGroupName').value.trim(); if (!name) return; state.groups.push({ id: 'g-' + Date.now(), name, tickers: [], tags: [], note: '' }); saveState(); e.target.reset(); renderNotes(); }
function deleteGroup(id) { state.groups = state.groups.filter(g => g.id !== id); saveState(); renderNotes(); }
function toggleGroupTicker(gid, ticker) { const g = state.groups.find(x => x.id === gid); if (!g) return; g.tickers = g.tickers.includes(ticker) ? g.tickers.filter(t => t !== ticker) : [...g.tickers, ticker]; saveState(); renderNotes(); }
function updateGroupNote(gid, val) { const g = state.groups.find(x => x.id === gid); if (g) { g.note = val; saveState(); } }
function addGroupTag(gid) { const input = document.getElementById('tag-in-' + gid), tag = (input.value || '').trim(); if (!tag) return; const g = state.groups.find(x => x.id === gid); if (g && !g.tags.includes(tag)) g.tags.push(tag); saveState(); renderNotes(); }
function addChecklistItem(e) { e.preventDefault(); const text = document.getElementById('newCheckText').value.trim(); if (!text) return; state.checklist.push({ id: 'c-' + Date.now(), text, done: false }); saveState(); e.target.reset(); renderNotes(); }
function toggleCheck(id) { const c = state.checklist.find(x => x.id === id); if (c) c.done = !c.done; saveState(); renderNotes(); }
function deleteCheck(id) { state.checklist = state.checklist.filter(x => x.id !== id); saveState(); renderNotes(); }
function renderNotes() {
  document.getElementById('groupsList').innerHTML = state.groups.length === 0 ? '<div class="empty">尚無自選分組。</div>' : state.groups.map(g => `<div style="border:1px solid var(--border);border-radius:8px;padding:10px;margin-bottom:10px;"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;"><strong>${escHtml(g.name)}</strong><button class="btn btn-danger btn-sm" type="button" onclick="deleteGroup('${g.id}')">刪除</button></div><div style="margin-bottom:6px;display:flex;gap:6px;flex-wrap:wrap;align-items:center;"><span class="muted">加入標的：</span>${['DEMO1','DEMO2','DEMO3'].map(t => `<button type="button" class="btn btn-sm ${g.tickers.includes(t) ? '' : 'btn-secondary'}" onclick="toggleGroupTicker('${g.id}','${t}')">${t}</button>`).join(' ')}</div><div style="margin-bottom:6px;">${g.tags.map(tg => `<span class="tag">#${escHtml(tg)}</span>`).join('')}</div><div class="toolbar" style="margin-bottom:6px;"><input id="tag-in-${g.id}" placeholder="新增標籤" style="padding:4px 8px;font-size:12px;"><button class="btn btn-secondary btn-sm" type="button" onclick="addGroupTag('${g.id}')">+ 標籤</button></div><textarea rows="2" style="width:100%;" placeholder="輸入筆記..." onchange="updateGroupNote('${g.id}', this.value)">${escHtml(g.note)}</textarea></div>`).join('');
  document.getElementById('checklistContainer').innerHTML = state.checklist.length === 0 ? '<div class="empty">尚無檢查項目。</div>' : state.checklist.map(c => `<div class="checklist-item ${c.done ? 'done' : ''}"><label><input type="checkbox" ${c.done ? 'checked' : ''} onchange="toggleCheck('${c.id}')"><span>${escHtml(c.text)}</span></label><button class="btn btn-danger btn-sm" type="button" onclick="deleteCheck('${c.id}')">刪除</button></div>`).join('');
}

function exportDividendsCsv() {
  const header = ['代號','名稱','除息日','領息日','每股配息','股數','預估金額','實際入帳','狀態','再投入','備註'];
  const rows = getActiveDividends().map(d => [d.ticker, d.name, d.exDate, d.payDate, d.perShare, d.shares, (d.perShare * d.shares).toFixed(2), d.actualAmount ?? '', getDividendStatus(d), d.reinvested ? '是' : '否', d.note || '']);
  downloadBlob('\uFEFF' + [header, ...rows].map(r => r.map(csvCell).join(',')).join('\r\n'), `dividends_${state.mode}_${TODAY_STR}.csv`, 'text/csv;charset=utf-8;');
}
function exportHoldingsCsv() {
  const holdings = getActiveHoldings(), cash = getActiveCash(), total = holdings.reduce((s, h) => s + h.shares * h.price, 0) + cash;
  const header = ['代號','名稱','產業','股數','單價','市值','占總資產%'];
  const rows = holdings.map(h => { const val = h.shares * h.price; return [h.ticker, h.name, h.sector || '未分類', h.shares, h.price, val.toFixed(2), total > 0 ? ((val / total) * 100).toFixed(2) : '0.00']; });
  rows.push(['CASH', '現金', '現金', '', '', cash.toFixed(2), total > 0 ? ((cash / total) * 100).toFixed(2) : '0.00']);
  downloadBlob('\uFEFF' + [header, ...rows].map(r => r.map(csvCell).join(',')).join('\r\n'), `holdings_${state.mode}_${TODAY_STR}.csv`, 'text/csv;charset=utf-8;');
}
function exportAllJson() { downloadBlob(JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), data: state }, null, 2), `dashboard_backup_${TODAY_STR}.json`, 'application/json;charset=utf-8;'); }
function restoreFromJson() {
  const file = document.getElementById('jsonRestoreInput').files[0], statusEl = document.getElementById('restoreStatus');
  if (!file) { statusEl.innerHTML = '<div class="notice notice-warn">請先選擇 JSON 備份檔案。</div>'; return; }
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result), data = parsed.data ? parsed.data : parsed;
      if (typeof data !== 'object' || data === null) throw new Error('格式錯誤');
      state = { ...defaultState(), ...data }; saveState(); renderAll();
      statusEl.innerHTML = '<div class="notice notice-info">JSON 備份還原成功，所有模組已更新。</div>';
    } catch (err) { statusEl.innerHTML = '<div class="notice notice-warn">還原失敗：JSON 格式不正確。</div>'; }
  };
  reader.readAsText(file, 'utf-8');
}

renderAll();