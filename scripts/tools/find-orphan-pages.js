/**
 * find-orphan-pages.js — 站内入链审计（正文级，不含导航/页脚）
 *
 * 为什么需要：sitemap 有 336 条，Bing 只收录了 71 条。排除页面本身有错之后，
 * 最常见的原因是「孤儿页」——只靠 sitemap 被发现，正文里没有任何其他页面指向它。
 * 搜索引擎对这类页面的抓取优先级最低。
 *
 * 做法：对每个 dist 页面，先剥掉 <header>/<nav>/<footer>（这些链接全站每页都有，
 * 计数会淹没有效信号），再抽取剩余 <a href>，统计每个目标页的「正文入链数」。
 *
 * 用法：
 *   node scripts/tools/find-orphan-pages.js            # 汇总 + 孤儿页清单
 *   node scripts/tools/find-orphan-pages.js --ar       # 只看阿语页
 *   node scripts/tools/find-orphan-pages.js --top 30   # 入链最多的页面
 */

const fs = require('fs');
const path = require('path');

const DIST = path.join(__dirname, '..', '..', 'dist');
const args = process.argv.slice(2);
const onlyAr = args.includes('--ar');
const onlyEn = args.includes('--en');
const withChrome = args.includes('--with-chrome');
const topIdx = args.indexOf('--top');
const TOP = topIdx >= 0 ? Number(args[topIdx + 1] || 20) : 20;

const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]
  );

function toUrl(file) {
  const rel = path.relative(DIST, file).split(path.sep).join('/');
  if (rel === 'index.html') return '/';
  if (rel.endsWith('/index.html')) return '/' + rel.slice(0, -'index.html'.length);
  return '/' + rel.replace(/\.html$/, '');
}

const NON_INDEXABLE = new Set(['404.html', 'offline.html', 'thank-you.html', 'privacy.html', 'terms.html']);

/** 剥掉全站共有的导航/页脚区块 */
function stripChrome(html) {
  return html
    .replace(/<header[\s\S]*?<\/header>/gi, ' ')
    .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<footer[\s\S]*?<\/footer>/gi, ' ')
    .replace(/<div class="mobile-menu[\s\S]*?<\/div>\s*<\/div>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ');
}

const files = walk(DIST).filter((f) => f.endsWith('.html'));
const pages = files
  .map((f) => ({ file: f, url: toUrl(f) }))
  .filter((p) => !NON_INDEXABLE.has(path.basename(p.file)));

const known = new Set(pages.map((p) => p.url));
const inbound = new Map(pages.map((p) => [p.url, new Set()]));

/**
 * 把 href 解析成站内规范路径。
 * 必须支持相对链接：本站大量页面用 "../products/downlights/index.html" 这类写法，
 * 早期版本只认 "/" 开头，导致把有相对入链的页面误报成孤儿页。
 */
function resolveHref(pageUrl, href) {
  const clean = href.split('#')[0].split('?')[0].trim();
  if (!clean) return null;
  let p;
  try {
    p = new URL(clean, 'https://site.local' + pageUrl).pathname;
  } catch {
    return null;
  }
  if (p.endsWith('/index.html')) p = p.slice(0, -'index.html'.length);
  else if (p.endsWith('.html')) p = p.replace(/\.html$/, '');
  if (p === '/index') p = '/';
  return p;
}

for (const page of pages) {
  const html = withChrome
    ? fs.readFileSync(page.file, 'utf8').replace(/<script[\s\S]*?<\/script>/gi, ' ')
    : stripChrome(fs.readFileSync(page.file, 'utf8'));
  for (const m of html.matchAll(/<a\s[^>]*href="([^"]+)"/gi)) {
    const href = m[1].trim();
    if (!href || /^(https?:|mailto:|tel:|#|javascript:)/i.test(href)) continue;
    const target = resolveHref(page.url, href);
    if (!target) continue;
    if (!known.has(target)) continue;
    if (target === page.url) continue;
    inbound.get(target).add(page.url);
  }
}

let list = pages.filter((p) => {
  if (onlyAr) return /-ar$|\/index-ar$|-ar\//.test(p.url) || p.url.endsWith('-ar');
  if (onlyEn) return !(/-ar$|-ar\//.test(p.url) || p.url.endsWith('-ar'));
  return true;
});

const counts = list.map((p) => ({ url: p.url, n: inbound.get(p.url).size }));
counts.sort((a, b) => a.n - b.n);

const orphans = counts.filter((c) => c.n === 0);
const weak = counts.filter((c) => c.n > 0 && c.n <= 2);

console.log(`审计页面 ${counts.length}（全站 ${pages.length}）`);
console.log(`正文入链 = 0（孤儿页）：${orphans.length}`);
console.log(`正文入链 1–2（弱链页）：${weak.length}`);
console.log(`正文入链中位数：${counts.map((c) => c.n).sort((a, b) => a - b)[Math.floor(counts.length / 2)]}`);

if (orphans.length) {
  console.log('\n--- 孤儿页（按 URL 排序）---');
  orphans.map((c) => c.url).sort().forEach((u) => console.log('  ' + u));
}

if (weak.length) {
  console.log('\n--- 弱链页（入链 1–2）---');
  weak.forEach((c) => console.log(`  ${c.n}  ${c.url}`));
}

console.log(`\n--- 入链最多 ${TOP} 页 ---`);
counts.slice().sort((a, b) => b.n - a.n).slice(0, TOP).forEach((c) => console.log(`  ${String(c.n).padStart(4)}  ${c.url}`));
