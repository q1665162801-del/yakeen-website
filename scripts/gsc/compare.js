/**
 * scripts/gsc/compare.js — 对比两个 GSC 快照，输出排名变化报告
 *
 * 用法:
 *   node scripts/gsc/compare.js <旧快照目录> <新快照目录> [--out 报告.md]
 *   node scripts/gsc/compare.js gsc-data/2026-12-04 gsc-data/2026-12-11
 *
 * 快照目录需包含 queries.csv + pages.csv（中文导出的「查询数.csv / 网页.csv」也兼容）。
 * 排名 Δ = 新 - 旧；Δ < 0 表示上移（数字变小 = 排名变好）。
 * 前十判定：position <= 10。
 */
'use strict';

const fs = require('fs');
const path = require('path');

/* ---------------- CSV 解析（处理 BOM + 引号内逗号） ---------------- */
function parseCsv(text) {
  text = text.replace(/^\uFEFF/, '');
  const rows = [];
  let row = [], field = '', inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQ = false;
      } else field += c;
    } else {
      if (c === '"') inQ = true;
      else if (c === ',') { row.push(field); field = ''; }
      else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
      else if (c === '\r') { /* skip */ }
      else field += c;
    }
  }
  if (field.length || row.length) row.push(field);
  return rows.filter(r => r.length > 1 || (r.length === 1 && r[0] !== ''));
}

/* ---------------- 列识别（兼容中英文表头） ---------------- */
function detectColumns(header) {
  const h = header.map(s => String(s).toLowerCase().trim());
  const find = (...kws) => h.findIndex(col => kws.some(k => col.includes(k)));
  return {
    key: find('查询', 'query', '页', 'page', 'country', '国家', 'device', '设备', 'date', '日期', 'appearance', '呈现'),
    clicks: find('点击', 'click'),
    impressions: find('展示', 'impression'),
    ctr: find('点击率', 'ctr'),
    position: find('排名', 'position'),
  };
}

function toRows(rows) {
  if (!rows.length) return [];
  const col = detectColumns(rows[0]);
  const out = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const key = (r[col.key] || '').trim().replace(/\s+/g, ' '); // 折叠换行/多空格，GSC 长尾操作符词常含换行
    if (!key) continue;
    out.push({
      key,
      clicks: parseInt(r[col.clicks], 10) || 0,
      impressions: parseInt(r[col.impressions], 10) || 0,
      ctr: (() => { const s = String(r[col.ctr] || '').trim(); return s.includes('%') ? (parseFloat(s) / 100 || 0) : (parseFloat(s) || 0); })(),
      position: parseFloat(r[col.position]) || 0,
    });
  }
  return out;
}

function toMap(rows) {
  const m = new Map();
  for (const r of rows) m.set(r.key, r);
  return m;
}

/* ---------------- 快照加载 ---------------- */
function findFile(dir, ...names) {
  let files;
  try { files = fs.readdirSync(dir); } catch { return null; }
  for (const n of names) {
    const f = files.find(x => x.toLowerCase() === n.toLowerCase());
    if (f) return path.join(dir, f);
  }
  return null;
}

function loadCsv(file) {
  if (!file || !fs.existsSync(file)) return [];
  return toRows(parseCsv(fs.readFileSync(file, 'utf8')));
}

function loadSnapshot(dir) {
  return {
    dir,
    name: path.basename(dir),
    queries: loadCsv(findFile(dir, 'queries.csv', '查询数.csv')),
    pages: loadCsv(findFile(dir, 'pages.csv', '网页.csv')),
    dates: loadCsv(findFile(dir, 'dates.csv', '图表.csv')),
  };
}

/* ---------------- 汇总指标 ---------------- */
function summarize(rows) {
  let imp = 0, clk = 0, posW = 0;
  for (const r of rows) { imp += r.impressions; clk += r.clicks; posW += r.position * r.impressions; }
  return {
    impressions: imp,
    clicks: clk,
    ctr: imp ? clk / imp : 0,
    position: imp ? posW / imp : 0, // 展示加权平均排名
  };
}

/* ---------------- 行对比 ---------------- */
function compareRows(oldRows, newRows) {
  const oldMap = toMap(oldRows);
  const newMap = toMap(newRows);
  const keys = new Set([...oldMap.keys(), ...newMap.keys()]);
  const changed = [], entered = [], left = [], appeared = [], disappeared = [];

  for (const key of keys) {
    const o = oldMap.get(key);
    const n = newMap.get(key);
    if (o && n) {
      const dPos = +(n.position - o.position).toFixed(2);
      const dImp = n.impressions - o.impressions;
      const dClk = n.clicks - o.clicks;
      const wasTop10 = o.position <= 10;
      const nowTop10 = n.position <= 10;
      const rec = { key, o, n, dPos, dImp, dClk };
      if (!wasTop10 && nowTop10) entered.push(rec);
      else if (wasTop10 && !nowTop10) left.push(rec);
      else if (Math.abs(dPos) >= 0.5) changed.push(rec);
    } else if (n) {
      appeared.push({ key, n });
    } else {
      disappeared.push({ key, o });
    }
  }
  return { changed, entered, left, appeared, disappeared };
}

/* ---------------- 格式化 ---------------- */
const fmt = {
  pct: v => (v * 100).toFixed(2) + '%',
  pos: v => v.toFixed(1),
  delta: (d, suffix = '') => {
    if (d === 0) return '0' + suffix;
    const sign = d > 0 ? '+' : '';
    return sign + d + suffix;
  },
  arrow: d => d < 0 ? '↑' : d > 0 ? '↓' : '–',
};

function printRow(rec, label) {
  const o = rec.o, n = rec.n;
  return `${label} ${rec.key}\n` +
    `    排名 ${fmt.pos(o.position)} → ${fmt.pos(n.position)} (${fmt.delta(rec.dPos)})  ` +
    `展示 ${o.impressions} → ${n.impressions} (${fmt.delta(rec.dImp)})  ` +
    `点击 ${o.clicks} → ${n.clicks} (${fmt.delta(rec.dClk)})`;
}

function renderReport(oldSnap, newSnap) {
  const oldQ = summarize(oldSnap.queries);
  const newQ = summarize(newSnap.queries);
  const oldP = summarize(oldSnap.pages);
  const newP = summarize(newSnap.pages);

  const q = compareRows(oldSnap.queries, newSnap.queries);
  const p = compareRows(oldSnap.pages, newSnap.pages);

  // 排序：上移/下移按 |Δposition| 降序；新增/消失按展示降序
  const byAbsPos = (a, b) => Math.abs(b.dPos) - Math.abs(a.dPos);
  q.changed.sort(byAbsPos); p.changed.sort(byAbsPos);
  q.entered.sort(byAbsPos); q.left.sort(byAbsPos);
  p.entered.sort(byAbsPos); p.left.sort(byAbsPos);
  q.appeared.sort((a, b) => b.n.impressions - a.n.impressions);
  q.disappeared.sort((a, b) => b.o.impressions - a.o.impressions);
  p.appeared.sort((a, b) => b.n.impressions - a.n.impressions);
  p.disappeared.sort((a, b) => b.o.impressions - a.o.impressions);

  const up = q.changed.filter(r => r.dPos < 0);
  const down = q.changed.filter(r => r.dPos > 0);
  const pUp = p.changed.filter(r => r.dPos < 0);
  const pDown = p.changed.filter(r => r.dPos > 0);

  const L = [];
  L.push('═══ GSC 快照对比报告 ═══');
  L.push(`旧快照: ${oldSnap.name}    新快照: ${newSnap.name}`);
  L.push('');
  L.push('─── 总览（按查询聚合）───');
  L.push(`展示: ${oldQ.impressions} → ${newQ.impressions}  (${fmt.delta(newQ.impressions - oldQ.impressions)})`);
  L.push(`点击: ${oldQ.clicks} → ${newQ.clicks}  (${fmt.delta(newQ.clicks - oldQ.clicks)})`);
  L.push(`CTR:  ${fmt.pct(oldQ.ctr)} → ${fmt.pct(newQ.ctr)}`);
  L.push(`平均排名(展示加权): ${fmt.pos(oldQ.position)} → ${fmt.pos(newQ.position)}  (${fmt.delta(+(newQ.position - oldQ.position).toFixed(2))})`);
  L.push('');

  const top10old = oldSnap.queries.filter(r => r.position <= 10).length;
  const top10new = newSnap.queries.filter(r => r.position <= 10).length;
  L.push(`前十查询数: ${top10old} → ${top10new}  (${fmt.delta(top10new - top10old)})`);
  const top10oldP = oldSnap.pages.filter(r => r.position <= 10).length;
  const top10newP = newSnap.pages.filter(r => r.position <= 10).length;
  L.push(`前十页面数: ${top10oldP} → ${top10newP}  (${fmt.delta(top10newP - top10oldP)})`);
  L.push('');

  if (q.entered.length) {
    L.push(`─── 📈 查询词：新进前十（${q.entered.length}）───`);
    q.entered.forEach(r => L.push(printRow(r, '  ✅')));
    L.push('');
  }
  if (q.left.length) {
    L.push(`─── 📉 查询词：掉出前十（${q.left.length}）───`);
    q.left.forEach(r => L.push(printRow(r, '  ⚠️')));
    L.push('');
  }
  if (up.length) {
    L.push(`─── ⬆️ 查询词：上移最显著（${up.length}，按 |Δ排名|）───`);
    up.slice(0, 20).forEach(r => L.push(printRow(r, '  ' + fmt.arrow(r.dPos))));
    L.push('');
  }
  if (down.length) {
    L.push(`─── ⬇️ 查询词：下移最显著（${down.length}）───`);
    down.slice(0, 20).forEach(r => L.push(printRow(r, '  ' + fmt.arrow(r.dPos))));
    L.push('');
  }
  if (q.appeared.length) {
    L.push(`──— 🆕 查询词：新增（旧无新有，共 ${q.appeared.length}，按展示 top 20）──—`);
    q.appeared.slice(0, 20).forEach(r =>
      L.push(`  🆕 ${r.key}  排名 ${fmt.pos(r.n.position)}  展示 ${r.n.impressions}  点击 ${r.n.clicks}`));
    L.push('');
  }
  if (q.disappeared.length) {
    L.push(`──— ❌ 查询词：消失（旧有新无，共 ${q.disappeared.length}，按原展示 top 10）──—`);
    q.disappeared.slice(0, 10).forEach(r =>
      L.push(`  ❌ ${r.key}  原排名 ${fmt.pos(r.o.position)}  原展示 ${r.o.impressions}`));
    L.push('');
  }

  if (p.entered.length || p.left.length || pUp.length || pDown.length) {
    L.push('════════════ 页面维度 ════════════');
    if (p.entered.length) {
      L.push(`──— 📈 页面：新进前十（${p.entered.length}）──—`);
      p.entered.forEach(r => L.push(printRow(r, '  ✅')));
      L.push('');
    }
    if (p.left.length) {
      L.push(`──— 📉 页面：掉出前十（${p.left.length}）──—`);
      p.left.forEach(r => L.push(printRow(r, '  ⚠️')));
      L.push('');
    }
    if (pUp.length) {
      L.push(`──— ⬆️ 页面：上移最显著（top 15）──—`);
      pUp.slice(0, 15).forEach(r => L.push(printRow(r, '  ' + fmt.arrow(r.dPos))));
      L.push('');
    }
    if (pDown.length) {
      L.push(`──— ⬇️ 页面：下移最显著（top 15）──—`);
      pDown.slice(0, 15).forEach(r => L.push(printRow(r, '  ' + fmt.arrow(r.dPos))));
      L.push('');
    }
  }

  return L.join('\n');
}

/* ---------------- main ---------------- */
function main() {
  const args = process.argv.slice(2);
  let outFile = null;
  const pos = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--out' && args[i + 1]) { outFile = args[++i]; }
    else pos.push(args[i]);
  }
  if (pos.length < 2) {
    console.error('用法: node scripts/gsc/compare.js <旧快照目录> <新快照目录> [--out 报告.md]');
    process.exit(1);
  }
  const [oldDir, newDir] = pos.map(p => path.isAbsolute(p) ? p : path.resolve(p));
  if (!fs.existsSync(oldDir)) { console.error('旧快照目录不存在: ' + oldDir); process.exit(1); }
  if (!fs.existsSync(newDir)) { console.error('新快照目录不存在: ' + newDir); process.exit(1); }

  const oldSnap = loadSnapshot(oldDir);
  const newSnap = loadSnapshot(newDir);
  const report = renderReport(oldSnap, newSnap);
  console.log(report);
  if (outFile) {
    fs.mkdirSync(path.dirname(outFile), { recursive: true });
    fs.writeFileSync(outFile, report, 'utf8');
    console.log('\n报告已写入: ' + outFile);
  }
}

main();
