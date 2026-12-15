#!/usr/bin/env node
/**
 * 索引基线快照。
 *
 * 为什么需要它：此前每一轮改动都没有 before 数据，导致"改了这么多到底有没有用"
 * 无法回答。本脚本把「站点事实」与「Search Console 事实」固化成可 diff 的文件，
 * 供之后任意时间点重跑并对比。
 *
 * 用法：
 *   node baseline/capture.js                 # 写入 baseline/<今天>/
 *   node baseline/capture.js 2026-12-15      # 指定快照目录名
 *
 * 输入：
 *   dist/sitemap.xml                         构建产物，当前站点全量 URL
 *   dist/**\/*.html                           页面事实来源
 *   baseline/source/<快照名>/valid.csv        GSC「已编入索引」导出（网址,上次抓取日期）
 *   baseline/source/<快照名>/coverage.csv     GSC 覆盖报告汇总（日期,未编入索引,已编入索引,展示）
 *   baseline/source/<快照名>/reasons.csv      GSC 未编入索引原因明细（原因,来源,验证,网页）
 *   gsc-data/<最新日期>/queries.csv           查询级点击/展示/排名
 *   gsc-data/<最新日期>/pages.csv             页面级点击/展示/排名
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const snapName = process.argv[2] || new Date().toISOString().slice(0, 10);
const OUT = path.join(ROOT, 'baseline', snapName);
const SRC = path.join(ROOT, 'baseline', 'source', snapName);

const dist = (p) => path.join(ROOT, 'dist', p);
const read = (p, fallback = '') => (fs.existsSync(p) ? fs.readFileSync(p, 'utf-8') : fallback);

// 归一化 URL：去掉协议、www、.html、尾斜杠、大小写差异
const norm = (u) => {
  let s = String(u).trim().replace(/^https?:\/\//, '').replace(/^www\./, '');
  s = s.split('?')[0].split('#')[0];
  s = s.replace(/\/index\.html$/, '/').replace(/\.html$/, '');
  if (s.length > 1) s = s.replace(/\/$/, '');
  return s.toLowerCase();
};

// ── 站点事实 ────────────────────────────────────────────────
const sitemapUrls = [...read(dist('sitemap.xml')).matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);

function distFileFor(url) {
  const p = new URL(url).pathname;
  const candidates = [
    p.endsWith('/') ? p + 'index.html' : p + '.html',
    p.endsWith('/') ? p + 'index.html' : p + '.html',
    p.endsWith('/') ? p + 'index.html' : p,
  ];
  for (const c of candidates) {
    const f = dist(c.replace(/^\//, ''));
    if (fs.existsSync(f)) return f;
  }
  return null;
}

const pick = (html, re) => {
  const m = html.match(re);
  return m ? m[1].replace(/\s+/g, ' ').trim() : '';
};

const facts = sitemapUrls.map((url) => {
  const file = distFileFor(url);
  const html = file ? fs.readFileSync(file, 'utf-8') : '';
  const title = pick(html, /<title>([\s\S]*?)<\/title>/i);
  const desc = pick(html, /<meta\s+name="description"\s+content="([\s\S]*?)"/i);
  const canonical = pick(html, /<link\s+rel="canonical"\s+href="([^"]+)"/i);
  const robots = pick(html, /<meta\s+name="robots"\s+content="([^"]+)"/i);
  const h1 = pick(html, /<h1[^>]*>([\s\S]*?)<\/h1>/i).replace(/<[^>]+>/g, '');
  const pathname = new URL(url).pathname;
  const lang = /index-ar|\/ar\/|-ar$/.test(pathname.replace(/\/$/, '')) ? 'ar' : 'en';
  return {
    url,
    path: pathname,
    lang,
    built: file ? 'yes' : 'NO',
    title,
    title_len: title.length,
    desc_len: desc.length,
    h1,
    canonical,
    canonical_self: norm(canonical) === norm(url) ? 'yes' : 'no',
    robots,
    noindex: /noindex/i.test(robots) ? 'yes' : 'no',
  };
});

// ── Search Console 事实 ─────────────────────────────────────
// 正规 CSV 解析：支持引号包裹、引号转义、字段内换行（GSC 的长查询经常带换行）
function parseCsv(text) {
  const s = text.replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inQuotes) {
      if (c === '"') {
        if (s[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else if (c === '\r') { /* skip */ }
    else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.length > 1 || (r[0] || '').trim() !== '');
}

const csv = (p) => {
  const rows = parseCsv(read(p));
  if (!rows.length) return [];
  const head = rows[0].map((h) => h.trim());
  return rows.slice(1).map((cells) => {
    const o = {};
    head.forEach((h, i) => (o[h] = (cells[i] ?? '').trim()));
    return o;
  });
};

const indexed = csv(path.join(SRC, 'valid.csv')).map((r) => r['网址']).filter(Boolean);
const reasons = csv(path.join(SRC, 'reasons.csv'));
const series = csv(path.join(SRC, 'coverage.csv')).map((r) => ({
  date: r['日期'],
  unindexed: r['未编入索引'],
  indexed: r['已编入索引'],
  impressions: r['展示'],
}));

const indexedSet = new Set(indexed.map(norm));
const sitemapSet = new Set(facts.map((f) => norm(f.url)));
const factsIndexed = facts.filter((f) => indexedSet.has(norm(f.url)));
const gap = facts.filter((f) => !indexedSet.has(norm(f.url)));
// 已收录但当前 sitemap 中不存在：旧 URL 残留在索引里，与"未收录"是两回事
const legacyIndexed = indexed.filter((u) => !sitemapSet.has(norm(u)));
const overlap = factsIndexed.length;

// 最新 GSC 查询数据目录
const gscDirs = fs.existsSync(path.join(ROOT, 'gsc-data'))
  ? fs.readdirSync(path.join(ROOT, 'gsc-data')).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort()
  : [];
const gscLatest = gscDirs[gscDirs.length - 1] || null;

const num = (rows, key) => rows.reduce((s, r) => s + (parseInt(r[key], 10) || 0), 0);
const q = gscLatest ? csv(path.join(ROOT, 'gsc-data', gscLatest, 'queries.csv')) : [];
const pg = gscLatest ? csv(path.join(ROOT, 'gsc-data', gscLatest, 'pages.csv')) : [];

// 趋势摘要
const last = series[series.length - 1] || {};
const peak7 = series.slice(-7);
const impAvg7 = peak7.length ? Math.round(num(peak7, 'impressions') / peak7.length) : 0;
const first = series[0] || {};

const summary = {
  snapshot: snapName,
  generated_at: new Date().toISOString(),
  site: {
    sitemap_urls: sitemapUrls.length,
    built_pages: facts.filter((f) => f.built === 'yes').length,
    unbuilt_pages: facts.filter((f) => f.built === 'NO').length,
    noindex_pages: facts.filter((f) => f.noindex === 'yes').length,
    canonical_not_self: facts.filter((f) => f.canonical_self === 'no').length,
    ar_pages: facts.filter((f) => f.lang === 'ar').length,
    en_pages: facts.filter((f) => f.lang === 'en').length,
  },
  google: {
    indexed: indexed.length,
    indexed_in_sitemap: overlap,
    indexed_legacy_not_in_sitemap: legacyIndexed.length,
    unindexed_gap: gap.length,
    coverage_latest_date: last.date || null,
    coverage_unindexed_reported: parseInt(last.unindexed, 10) || 0,
    coverage_indexed_reported: parseInt(last.indexed, 10) || 0,
    reasons: reasons.map((r) => ({ reason: r['原因'], source: r['来源'], pages: parseInt(r['网页'], 10) || 0 })),
  },
  gsc_performance: {
    data_date: gscLatest,
    queries: q.length,
    pages: pg.length,
    clicks: q.length ? num(q, '点击次数') : 0,
    impressions: q.length ? num(q, '展示') : 0,
  },
  trend: {
    first_date: first.date || null,
    first_indexed: parseInt(first.indexed, 10) || null,
    last_indexed: parseInt(last.indexed, 10) || null,
    last_impressions: parseInt(last.impressions, 10) || null,
    impressions_avg_last7: impAvg7,
  },
  external_links: {
    note: 'GSC「最新链接」导出仅 2 条，且均为自有资产（域名别名 + 官方 Facebook）。Bing 引荐网站同样只有 yakeen-lighting.com 与 facebook.com。',
    real_third_party: 0,
  },
};

// ── 输出 ────────────────────────────────────────────────────
fs.mkdirSync(OUT, { recursive: true });

const toCsv = (rows, cols) =>
  [cols.join(','), ...rows.map((r) => cols.map((c) => `"${String(r[c] ?? '').replace(/"/g, '""')}"`).join(','))].join('\n');

fs.writeFileSync(
  path.join(OUT, 'page-facts.csv'),
  toCsv(facts, ['url', 'path', 'lang', 'built', 'title', 'title_len', 'desc_len', 'h1', 'canonical', 'canonical_self', 'robots', 'noindex'])
);
fs.writeFileSync(path.join(OUT, 'unindexed-urls.txt'), gap.map((f) => f.url).join('\n') + '\n');
fs.writeFileSync(path.join(OUT, 'indexed-urls.txt'), indexed.join('\n') + '\n');
fs.writeFileSync(
  path.join(OUT, 'indexed-legacy-urls.txt'),
  `# 已被 Google 收录、但不在当前 sitemap 中的旧 URL（${legacyIndexed.length} 条）\n` + legacyIndexed.join('\n') + '\n'
);
fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(summary, null, 2));
fs.writeFileSync(path.join(OUT, 'coverage-timeseries.csv'), read(path.join(SRC, 'coverage.csv')));
fs.writeFileSync(path.join(OUT, 'coverage-reasons.csv'), read(path.join(SRC, 'reasons.csv')));
if (gscLatest) {
  fs.writeFileSync(path.join(OUT, 'gsc-queries.csv'), read(path.join(ROOT, 'gsc-data', gscLatest, 'queries.csv')));
  fs.writeFileSync(path.join(OUT, 'gsc-pages.csv'), read(path.join(ROOT, 'gsc-data', gscLatest, 'pages.csv')));
}

console.log(`快照写入 ${path.relative(ROOT, OUT)}`);
console.log(`  站点: ${summary.site.sitemap_urls} URL（EN ${summary.site.en_pages} / AR ${summary.site.ar_pages}）`);
console.log(`  未构建: ${summary.site.unbuilt_pages} | noindex: ${summary.site.noindex_pages} | canonical 非自指: ${summary.site.canonical_not_self}`);
console.log(`  Google 已收录: ${summary.google.indexed}（其中 ${summary.google.indexed_in_sitemap} 在当前站点内，${summary.google.indexed_legacy_not_in_sitemap} 为旧 URL 残留）`);
console.log(`  当前站点未收录: ${summary.google.unindexed_gap}`);
console.log(`  覆盖报告(截至 ${summary.google.coverage_latest_date}): 已编入 ${summary.google.coverage_indexed_reported} / 未编入 ${summary.google.coverage_unindexed_reported}`);
console.log(`  展示量 近7日日均: ${summary.trend.impressions_avg_last7}`);
if (summary.google.indexed_in_sitemap + summary.google.unindexed_gap !== summary.site.sitemap_urls) {
  console.log('  ⚠️  站内已收录 + 未收录 不等于 sitemap 全量，valid.csv 可能不完整');
}
