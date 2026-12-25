/**
 * build/hero-picture-preload.js — 给 <picture> 首屏图补 preload
 *
 * 为什么：全站有两条首屏图路线。
 *   1. .hero-bg-N 背景图 → hero-webp.js 已经写了「样式 + 两条带 media 的 preload」，
 *      129 个页面走这条，LCP 发现得早。
 *   2. <picture> + fetchpriority="high" → 首页、阿语首页和 21 篇博客文章走这条，
 *      从来没有 preload。浏览器要等 CSS/HTML 解析到 <picture> 才知道该下哪张图，
 *      移动端 LCP 因此白等一个 RTT。
 *
 * 这一步只补第二条：把 picture 里已经写好的 webp 源，原样提升成 <link rel=preload>。
 * 不在这一步发明新尺寸，也不改 HTML 里的图 —— 只是让浏览器提前知道同一张图。
 *
 * 顺序：必须在 hash-assets.js 之前，让 preload 的 URL 一起被内容哈希改写。
 */

const fs = require('fs');
const path = require('path');
const { DIST } = require('./config');

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name.endsWith('.html')) out.push(p);
  }
  return out;
}

function preloadsFor(html) {
  const tags = [];
  // 已经是背景图路线（含 preload 标记）的页面直接跳过，避免重复预加载
  if (/data-hero-preload/.test(html)) return tags;

  const pictures = [...html.matchAll(/<picture[\s\S]{0,1500}?<\/picture>/g)].map((m) => m[0]);
  for (const block of pictures) {
    if (!/fetchpriority="high"/.test(block)) continue;

    // AVIF 排在 WebP 前面，所以这里优先取 AVIF —— preload 必须指向浏览器
    // 真正会选中的那个文件，否则等于多下一份。
    const mobile = block.match(/<source[^>]*media="\(max-width:\s*768px\)"[^>]*srcset="([^"]+\.(?:avif|webp))"/i);
    const desktop = block.match(/<source(?![^>]*media=)[^>]*srcset="([^"]+\.(?:avif|webp))"/i);

    if (mobile) {
      // AVIF preload 必须带 type：不支持的浏览器按 HTML 规范跳过这条 preload，
      // picture 里的 <source type="image/avif"> 也会被同一个浏览器忽略，
      // 两边一致回退到 WebP。不带 type 老浏览器会下了 AVIF 解码失败，
      // picture 又回退 WebP，变成双下载。
      const typeAttr = /\.avif$/i.test(mobile[1]) ? ' type="image/avif"' : '';
      tags.push(
        `  <link rel="preload" as="image"${typeAttr} href="${mobile[1]}" fetchpriority="high" media="(max-width: 768px)" data-hero-preload-mobile="1">`
      );
    }
    if (desktop) {
      const typeAttr = /\.avif$/i.test(desktop[1]) ? ' type="image/avif"' : '';
      tags.push(
        `  <link rel="preload" as="image"${typeAttr} href="${desktop[1]}" fetchpriority="high" media="(min-width: 768px)" data-hero-preload="1">`
      );
    }
    break; // 一页只有一个 LCP 图
  }

  // 没有 <picture> 包裹、但同样是首屏高优先级的裸图
  if (!tags.length) {
    const bare = html.match(/<img(?=[^>]*fetchpriority="high")(?=[^>]*src="([^"]+\.(?:webp|jpg|jpeg|png))")[^>]*>/i);
    if (bare) {
      tags.push(`  <link rel="preload" as="image" href="${bare[1]}" fetchpriority="high" data-hero-preload="1">`);
    }
  }

  return tags;
}

function heroPicturePreload() {
  if (!fs.existsSync(DIST)) return { injected: 0 };

  let injected = 0;
  for (const file of walk(DIST)) {
    const html = fs.readFileSync(file, 'utf-8');
    if (!/fetchpriority="high"/.test(html)) continue;
    const tags = preloadsFor(html);
    if (!tags.length) continue;

    const next = html.replace('</head>', tags.join('\n') + '\n</head>');
    if (next === html) continue;
    fs.writeFileSync(file, next);
    injected++;
  }

  console.log(`   ✅ ${injected} 个页面补上了 <picture> 首屏图 preload`);
  return { injected };
}

if (require.main === module) heroPicturePreload();

module.exports = { heroPicturePreload };
