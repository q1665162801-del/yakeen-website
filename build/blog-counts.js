/**
 * 索引页计数自动统计
 *
 * 为什么：索引页的“All Insights”与分类徽章数字此前是手改的。2026-12-14 出现过
 * All 显示 45、实际卡片 78 的错位（英文 72 vs 78 同样错位），根源就是人工维护。
 *
 * 做法：以构建产物中的 data-category 卡片数为唯一事实，重写筛选徽章与统计位。
 * 只处理计数，不改卡片内容；找不到结构的页面直接跳过。
 */

const fs = require('fs');
const path = require('path');

const DIST = path.join(__dirname, '..', 'dist');

const AR_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
const toArabic = (n) => String(n).replace(/\d/g, (d) => AR_DIGITS[Number(d)]);

function processPage(rel) {
  const file = path.join(DIST, rel);
  if (!fs.existsSync(file)) return null;

  let html = fs.readFileSync(file, 'utf8');

  // 1. 以卡片属性为事实来源
  const counts = {};
  const cardRe = /data-category="([a-z-]+)"/g;
  let m;
  while ((m = cardRe.exec(html)) !== null) {
    counts[m[1]] = (counts[m[1]] || 0) + 1;
  }
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  if (!total) return null;

  const isAr = /data-digits="ar"/.test(html) || /<html[^>]+lang="ar"/.test(html);
  const fmt = (n) => (isAr ? toArabic(n) : String(n));

  // 2. 筛选徽章：data-filter 后的第一个 blog-filter-count
  html = html.replace(
    /(data-filter="([a-z-]+)"[\s\S]{0,160}?<span class="blog-filter-count">)(\d+)(<\/span>)/g,
    (full, pre, key, _old, post) => {
      const n = key === 'all' ? total : counts[key] || 0;
      return pre + n + post;
    }
  );

  // 3. 统计位首个数字（总篇数），保留 data-digits 属性
  let replaced = false;
  html = html.replace(
    /(<div class="blog-stat-num" data-target=")(\d+)("(?:[^>]*)>)([^<]*)(<\/div>)/,
    (full, pre, _old, mid, value, post) => {
      if (replaced) return full;
      replaced = true;
      return pre + total + mid + fmt(total) + post;
    }
  );

  fs.writeFileSync(file, html, 'utf8');
  return { rel, total, counts, ar: isAr };
}

const targets = ['blog/index.html', 'blog/index-ar.html'];
const results = targets.map(processPage).filter(Boolean);

for (const r of results) {
  const parts = Object.entries(r.counts)
    .map(([k, v]) => `${k}=${v}`)
    .join(' ');
  console.log(`🔢 ${r.rel}: total=${r.total} ${parts}`);
}
if (!results.length) console.log('⚠️  索引计数：未找到可统计页面');
