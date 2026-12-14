/**
 * llms.txt 自动页面索引
 *
 * 为什么：llms.txt 此前是手写的，每新增一批页面就必须人工补登，漏登即等于
 * 在 AI 答案引擎里不存在（2026-12-14 花灯 8 页曾全部漏登）。
 *
 * 做法：保留 llms.txt 中所有手写章节（定位、实体事实），只重建标记区间内的
 * 页面清单。数据源是构建产物，不是源码，因此与实际发布页逐一对齐。
 *
 * 运行顺序：必须在 build/index.js（含 entity.js 注入）之后、audit.js 之前。
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const FILE = path.join(DIST, 'llms.txt');

const START = '<!--AUTO:PAGES-->';
const END = '<!--/AUTO:PAGES-->';
const BASE = 'https://www.yakeenlighting.com';

if (!fs.existsSync(FILE)) {
  console.log('⚠️  llms.txt 不存在，跳过自动索引');
  process.exit(0);
}

let text = fs.readFileSync(FILE, 'utf8');
if (!text.includes(START) || !text.includes(END)) {
  console.log('⚠️  llms.txt 缺少自动索引标记，跳过');
  process.exit(0);
}

function walk(dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, acc);
    else if (entry.name.endsWith('.html')) acc.push(full);
  }
  return acc;
}

function readPage(file) {
  const html = fs.readFileSync(file, 'utf8');
  const head = html.slice(0, 12000);

  if (/<meta[^>]+name=["']robots["'][^>]+content=["'][^"']*noindex/i.test(head)) return null;

  const title = (head.match(/<title>([^<]*)<\/title>/) || [])[1];
  if (!title) return null;

  const canonical = (head.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/) || [])[1];
  const desc = (head.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/) || [])[1] || '';
  const lang = (head.match(/<html[^>]+lang=["']([a-zA-Z-]+)["']/) || [])[1] || 'en';

  const rel = path.relative(DIST, file).split(path.sep).join('/');
  const url = canonical || `${BASE}/${rel.replace(/index\.html$/, '')}`;

  return {
    rel,
    url,
    lang,
    title: title.trim(),
    desc: desc.replace(/\s+/g, ' ').trim().slice(0, 150),
  };
}

const pages = walk(DIST).map(readPage).filter(Boolean);

const groups = [
  { key: 'products', head: '### Product pages', test: (p) => p.rel.startsWith('products/') && p.lang === 'en' },
  { key: 'solutions', head: '### Sector and solution pages', test: (p) => p.rel.startsWith('solutions/') && p.lang === 'en' },
  { key: 'markets', head: '### GCC market pages', test: (p) => p.rel.startsWith('markets/') && p.lang === 'en' },
  { key: 'blog-en', head: '### Insights — English', test: (p) => p.rel.startsWith('blog/') && p.lang === 'en' },
  { key: 'blog-ar', head: '### Insights — Arabic (RTL)', test: (p) => p.rel.startsWith('blog/') && p.lang === 'ar' },
  // Arabic siblings of every non-blog section used to be missing entirely: the
  // index only ever grouped AR blog posts, so 40 AR pages (products, markets,
  // solutions, resources, core) were invisible to any model reading llms.txt.
  { key: 'products-ar', head: '### Product pages — Arabic (RTL)', test: (p) => p.rel.startsWith('products/') && p.lang === 'ar' },
  { key: 'solutions-ar', head: '### Sector and solution pages — Arabic (RTL)', test: (p) => p.rel.startsWith('solutions/') && p.lang === 'ar' },
  { key: 'markets-ar', head: '### GCC market pages — Arabic (RTL)', test: (p) => p.rel.startsWith('markets/') && p.lang === 'ar' },
];

const out = [];
for (const g of groups) {
  const list = pages.filter(g.test).sort((a, b) => a.title.localeCompare(b.title));
  if (!list.length) continue;
  out.push(g.head, '');
  for (const p of list) {
    out.push(`- [${p.title}](${p.url})${p.desc ? `: ${p.desc}` : ''}`);
  }
  out.push('');
}

const other = pages.filter(
  (p) => p.lang === 'en' && !groups.some((g) => g.test(p))
);
if (other.length) {
  out.push('### Core pages', '');
  for (const p of other.sort((a, b) => a.title.localeCompare(b.title))) {
    out.push(`- [${p.title}](${p.url})${p.desc ? `: ${p.desc}` : ''}`);
  }
  out.push('');
}

// Arabic core pages (home, about, contact, resources, specification, projects)
const otherAr = pages.filter(
  (p) => p.lang === 'ar' && !groups.some((g) => g.test(p))
);
if (otherAr.length) {
  out.push('### Core pages — Arabic (RTL)', '');
  for (const p of otherAr.sort((a, b) => a.title.localeCompare(b.title))) {
    out.push(`- [${p.title}](${p.url})${p.desc ? `: ${p.desc}` : ''}`);
  }
  out.push('');
}

const block = out.join('\n').trimEnd();
const startAt = text.indexOf(START);
const endAt = text.indexOf(END);
text = text.slice(0, startAt) + START + '\n\n' + block + '\n\n' + text.slice(endAt);

// 去重：全文件范围，任何 URL 只保留首次出现（手写区优先，自动区其次）
// 手写章节里既有绝对 URL，也有以 / 开头的站内相对链接，两者都要归一化
const BASE_HOST = 'https://www.yakeenlighting.com';
const norm = (u) => {
  let s = u.startsWith('/') ? u.slice(1) : u.replace(BASE_HOST, '').replace(/^\/+/, '');
  return s.replace(/\/$/, '').replace(/index\.html$/, '').replace(/\.html$/, '');
};

const seen = new Set();
let dropped = 0;
const lines = text.split('\n');
const kept = [];

for (const line of lines) {
  if (!line.startsWith('- [')) {
    kept.push(line);
    continue;
  }
  const u = (line.match(/\((https?:\/\/[^)\s]+|\/[^)\s]*)\)/) || [])[1];
  if (!u) {
    kept.push(line);
    continue;
  }
  const k = norm(u);
  if (seen.has(k)) {
    dropped += 1;
    continue;
  }
  seen.add(k);
  kept.push(line);
}

// 删除因去重而变空的章节标题
const cleaned = [];
for (let i = 0; i < kept.length; i += 1) {
  const line = kept[i];
  if (/^###\s/.test(line)) {
    let j = i + 1;
    while (j < kept.length && kept[j].trim() === '') j += 1;
    const nextIsBullet = j < kept.length && kept[j].startsWith('- [');
    const nextIsHeading = j >= kept.length || /^#{2,3}\s/.test(kept[j]);
    if (!nextIsBullet && nextIsHeading) {
      i = j - 1;
      continue;
    }
  }
  cleaned.push(line);
}

text = cleaned.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
if (dropped) console.log(`🧹 llms.txt 去重：移除 ${dropped} 条重复页面链接`);

fs.writeFileSync(FILE, text, 'utf8');
console.log(`✅ llms.txt 自动索引：${pages.length} 页（EN ${pages.filter((p) => p.lang === 'en').length} / AR ${pages.filter((p) => p.lang === 'ar').length}）`);

// 覆盖守卫：分组规则是新的静默失败点（AR 非博客页曾整批漏登 40 页）。
// 任何一页没出现在最终文本里都必须报出来，而不是靠人去数。
const missingPages = pages.filter((p) => p.url !== BASE && !text.includes(p.url));
if (missingPages.length) {
  console.warn(`⚠️  llms.txt 覆盖不全：${missingPages.length} 页未列入`);
  for (const p of missingPages.slice(0, 20)) console.warn(`    ${p.url}`);
} else {
  console.log(`   ✓ 覆盖校验：${pages.length} 页全部出现在 llms.txt`);
}
