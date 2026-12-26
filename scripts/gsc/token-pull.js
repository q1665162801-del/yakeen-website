/**
 * scripts/gsc/token-pull.js — 用临时 OAuth access token 拉取 GSC 数据
 *
 * 用途：不想配置服务账号时的最快路径。token 来自
 *   https://developers.google.com/oauthplayground/
 *   授权范围选 https://www.googleapis.com/auth/webmasters.readonly
 * token 有效期约 1 小时，足够完整拉取。
 *
 * 用法:
 *   node scripts/gsc/token-pull.js --token "ya29.xxx"
 *   node scripts/gsc/token-pull.js --token "ya29.xxx" --days 28 --compare
 */
'use strict';

const https = require('https');
const fs = require('fs');
const path = require('path');

const argv = process.argv.slice(2);
const arg = (name, def) => {
  const i = argv.indexOf(name);
  return i !== -1 && argv[i + 1] ? argv[i + 1] : def;
};
const TOKEN = arg('--token', '');
const DAYS = parseInt(arg('--days', '28'), 10);
const SITE = arg('--site', 'https://www.yakeenlighting.com/');
const COMPARE = argv.includes('--compare');

if (!TOKEN) {
  console.error('缺少 --token。请在 https://developers.google.com/oauthplayground/ 授权 webmasters.readonly 后取 Access token。');
  process.exit(1);
}

const REPO_ROOT = path.resolve(__dirname, '..', '..');
const DATA_ROOT = path.join(REPO_ROOT, 'gsc-data');

function iso(d) { return d.toISOString().slice(0, 10); }
const end = new Date(); end.setUTCDate(end.getUTCDate() - 2);   // GSC 有 2 天延迟
const start = new Date(end); start.setUTCDate(start.getUTCDate() - (DAYS - 1));

function query(dimensions, rowLimit = 1000) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({ startDate: iso(start), endDate: iso(end), dimensions, rowLimit });
    const url = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(SITE)}/searchAnalytics/query`;
    const req = https.request(url, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + TOKEN,
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
      },
    }, res => {
      let b = '';
      res.on('data', d => (b += d));
      res.on('end', () => {
        if (res.statusCode !== 200) return reject(new Error(`HTTP ${res.statusCode}: ${b.slice(0, 300)}`));
        try { resolve(JSON.parse(b).rows || []); } catch (e) { reject(e); }
      });
    });
    req.on('error', reject);
    req.setTimeout(30000, () => req.destroy(new Error('timeout')));
    req.write(body);
    req.end();
  });
}

function latestSnapshot() {
  if (!fs.existsSync(DATA_ROOT)) return null;
  const dirs = fs.readdirSync(DATA_ROOT).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
  return dirs.length ? dirs[dirs.length - 1] : null;
}

function parseCsvText(text) {
  const rows = []; let row = [], cell = '', quoted = false;
  text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
function loadOldQueries() {
  const snap = latestSnapshot();
  if (!snap) return null;
  for (const f of ['查询数.csv', 'queries.csv']) {
    const p = path.join(DATA_ROOT, snap, f);
    if (!fs.existsSync(p)) continue;
    const map = new Map();
    for (const r of parseCsvText(fs.readFileSync(p, 'utf8')).slice(1)) {
      if (r.length < 5) continue;
      map.set(r[0], { clicks: +r[1], impressions: +r[2], position: +r[4] });
    }
    console.log(`[对比基线] ${snap} 快照`);
    return map;
  }
  return null;
}

(async () => {
  console.log(`站点 ${SITE}\n区间 ${iso(start)} ~ ${iso(end)}（${DAYS} 天）\n`);

  const qRows = await query(['query']);
  const pRows = await query(['page']);
  const dRows = await query(['date']);

  const total = qRows.reduce((a, r) => ({
    clicks: a.clicks + r.clicks, impressions: a.impressions + r.impressions,
  }), { clicks: 0, impressions: 0 });
  const avgPos = qRows.length
    ? qRows.reduce((a, r) => a + r.position * r.impressions, 0) / total.impressions
    : 0;

  console.log('=== 总览 ===');
  console.log(`点击 ${total.clicks} · 展示 ${total.impressions} · CTR ${(total.clicks / (total.impressions || 1) * 100).toFixed(2)}% · 加权排名 ${avgPos.toFixed(2)}`);
  console.log(`查询数 ${qRows.length} · 页面数 ${pRows.length}`);

  console.log('\n=== 最近 3 天（确认数据新鲜度） ===');
  dRows.slice(-3).forEach(r => console.log(`  ${r.keys[0]}  点击 ${r.clicks} 展示 ${r.impressions} 排名 ${r.position.toFixed(1)}`));

  console.log('\n=== 清真寺与目标词 ===');
  const targets = ['mosque lighting', 'mosque light', 'luxury mosque lights', 'mosque wall sconce', 'islamic lighting',
    'restaurant lighting suppliers', 'f&b lighting solutions', 'saso 2902', 'saso 2902 2018',
    'hotel lighting suppliers', 'hospitality lighting suppliers', 'lighting suppliers in uae'];
  const qMap = new Map(qRows.map(r => [r.keys[0].toLowerCase(), r]));
  for (const t of targets) {
    const r = qMap.get(t);
    if (!r) { console.log(`  ${t.padEnd(34)} 未出现`); continue; }
    console.log(`  ${t.padEnd(34)} 排名 ${r.position.toFixed(1).padStart(5)} · ${String(r.impressions).padStart(4)} 展示 · ${r.clicks} 点击`);
  }

  console.log('\n=== 前 20 查询（按点击，再按展示） ===');
  [...qRows].sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions).slice(0, 20)
    .forEach(r => console.log(`  ${String(r.clicks).padStart(3)} 击 ${String(r.impressions).padStart(5)} 展 排名 ${r.position.toFixed(1).padStart(5)}  ${r.keys[0]}`));

  console.log('\n=== 距前十最近（排名 10-20，展示 ≥8） ===');
  qRows.filter(r => r.position >= 10 && r.position <= 20 && r.impressions >= 8)
    .sort((a, b) => (a.position - 10) - (b.position - 10) || b.impressions - a.impressions)
    .slice(0, 15)
    .forEach(r => console.log(`  排名 ${r.position.toFixed(2)} (差 ${(r.position - 10).toFixed(2)}) · ${String(r.impressions).padStart(4)} 展示 · ${r.keys[0]}`));

  console.log('\n=== 采购意图词（supplier/manufacturer/company/quotation） ===');
  const buy = qRows.filter(r => /\b(supplier|suppliers|manufacturer|manufacturers|company|companies|quotation|quote|wholesale|vendor)\b/i.test(r.keys[0]));
  const bImp = buy.reduce((a, r) => a + r.impressions, 0);
  const bClk = buy.reduce((a, r) => a + r.clicks, 0);
  console.log(`  合计 ${buy.length} 词 · ${bImp} 展示 · ${bClk} 点击`);
  buy.sort((a, b) => b.impressions - a.impressions).slice(0, 12)
    .forEach(r => console.log(`    ${String(r.impressions).padStart(4)} 展 排名 ${r.position.toFixed(1).padStart(5)} · ${r.keys[0]}`));

  if (COMPARE) {
    const old = loadOldQueries();
    if (old) {
      const up = [], down = [], added = [];
      for (const r of qRows) {
        const k = r.keys[0].toLowerCase();
        const o = old.get(r.keys[0]) || old.get(k);
        if (!o) { if (r.impressions >= 10) added.push(r); continue; }
        const d = r.position - o.position;
        if (Math.abs(d) >= 3 && r.impressions >= 8) (d < 0 ? up : down).push({ q: r.keys[0], from: o.position, to: r.position, imp: r.impressions });
      }
      console.log('\n=== 排名上升（≥3 位） ===');
      up.sort((a, b) => (a.to - a.from) - (b.to - b.from)).slice(0, 12)
        .forEach(r => console.log(`  ${r.from.toFixed(1)} → ${r.to.toFixed(1)}  (${r.imp} 展)  ${r.q}`));
      console.log('\n=== 排名下滑（≥3 位） ===');
      down.sort((a, b) => (b.to - b.from) - (a.to - a.from)).slice(0, 12)
        .forEach(r => console.log(`  ${r.from.toFixed(1)} → ${r.to.toFixed(1)}  (${r.imp} 展)  ${r.q}`));
      console.log('\n=== 新出现（展示 ≥10） ===');
      added.sort((a, b) => b.impressions - a.impressions).slice(0, 15)
        .forEach(r => console.log(`  ${r.impressions} 展 · 排名 ${r.position.toFixed(1)}  ${r.keys[0]}`));
    }
  }

  // 存快照，便于以后对比
  const outDir = path.join(DATA_ROOT, iso(new Date()));
  fs.mkdirSync(outDir, { recursive: true });
  const toCsv = (rows, header) => [header].concat(rows.map(r => [r.keys[0], r.clicks, r.impressions, r.ctr, r.position].join(','))).join('\n');
  fs.writeFileSync(path.join(outDir, '查询数.csv'), toCsv(qRows, 'Top queries,Clicks,Impressions,CTR,Position'), 'utf8');
  fs.writeFileSync(path.join(outDir, '网页.csv'), toCsv(pRows, 'Top pages,Clicks,Impressions,CTR,Position'), 'utf8');
  console.log(`\n已保存快照: gsc-data/${iso(new Date())}/`);
})().catch(e => { console.error('拉取失败:', e.message); process.exit(2); });
