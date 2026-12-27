/**
 * build/hero-webp.js — Optimize hero background images
 * 
 * 1. Moves background-image from inline style to a page-level <style> block
 *    using unique classes. Prevents double-download (JPG + WebP).
 * 2. Adds responsive mobile hero (768px wide WebP) for screens ≤ 768px.
 * 3. Injects <link rel="preload"> for the hero WebP image.
 * 
 * Mobile hero images are ~80% smaller than desktop versions, making a huge
 * difference on mobile data plans and slower networks.
 */
const fs = require('fs');
const path = require('path');
const { DIST } = require('./config');

const MOBILE_BREAKPOINT = '768px';

function findHeroBgImages(html) {
  // Find all hero bg divs with a raster background-image in inline style.
  // WebP is matched too: several heroes ship only as WebP, and skipping them
  // left the inline style in place (over the inline-style budget) while the
  // page kept a reference that had no file behind it.
  const re = /<div([^>]*class="[^"]*(?:page-hero-bg|home-hero-bg)[^"]*"[^>]*style="[^"]*background-image:\s*url\(['"]?([^'")]+\.(?:jpg|jpeg|png|webp))['"]?\)[^"]*"[^>]*)>/gi;
  const results = [];
  let m;
  while ((m = re.exec(html)) !== null) {
    results.push({
      fullMatch: m[0],
      attrs: m[1],
      jpgUrl: m[2],
    });
  }
  return results;
}

function mobileWebpExists(jpgUrl) {
  // Hero-specific 768px render first, then the generic -768.webp sibling
  // that build/responsive-images.js creates for content images.
  const base = jpgUrl.replace(/\.(jpg|jpeg|png|webp)$/i, '');
  for (const candidate of [`${base}-mobile.webp`, `${base}-768.webp`]) {
    const rel = candidate.startsWith('/') ? candidate.slice(1) : candidate;
    if (fs.existsSync(path.join(DIST, rel))) return candidate;
  }
  return null;
}

function avifExists(webpUrl) {
  const avifUrl = webpUrl.replace(/\.webp$/i, '.avif');
  const rel = avifUrl.startsWith('/') ? avifUrl.slice(1) : avifUrl;
  if (fs.existsSync(path.join(DIST, rel))) return avifUrl;
  return null;
}

function processFile(filePath) {
  let html = fs.readFileSync(filePath, 'utf8');
  let changed = false;

  // Build CSS rules and update each div
  const cssRules = [];
  const heroBgs = findHeroBgImages(html);
  let heroIndex = 0;
  let firstHeroWebp = null;
  let firstHeroMobileWebp = null;

  for (const bg of heroBgs) {
    const jpgUrl = bg.jpgUrl;
    const webpUrl = jpgUrl.replace(/\.jpg$/, '.webp');
    const webpRelPath = webpUrl.startsWith('/') ? webpUrl.slice(1) : webpUrl;
    const webpAbsPath = path.join(DIST, webpRelPath);

    if (!fs.existsSync(webpAbsPath)) {
      // No desktop WebP twin. Keep the inline JPG for desktop and only swap in
      // the 768px variant on phones — !important is required because the
      // inline style would otherwise win over this rule.
      const mobileOnly = mobileWebpExists(jpgUrl);
      if (!mobileOnly) continue;
      const cls = `hero-bg-${heroIndex++}`;
      cssRules.push(
        `@media (max-width: ${MOBILE_BREAKPOINT}) { .${cls} { background-image: url('${mobileOnly}') !important; } }`
      );
      const attrs = bg.attrs.replace(/(class="[^"]*)/, `$1 ${cls}`);
      html = html.replace(bg.fullMatch, `<div${attrs}>`);
      changed = true;
      continue;
    }

    const className = `hero-bg-${heroIndex}`;
    heroIndex++;

    // AVIF 探针：一个同时满足「支持 AVIF」+「支持 image-set(type)」的 @supports 条件。
    // 选 image-set(type) 当探针是因为它比 AVIF 更晚进入浏览器（Chrome 113+ /
    // Safari 17.2+ / Firefox 113+），所以凡是通过探针的浏览器必然支持 AVIF；
    // 通不过的就退回纯 WebP，CSS 和 preload 两边用同一个探针，永远不会出现
    // 「preload 下了 AVIF、CSS 却选了 WebP」的双下载。
    // 注意：探针 URL 用 'x' 不带扩展名——@supports 只检查语法合法性不访问 URL，
    // 但 postdeploy-check 的 url() 抓取正则会按扩展名找图，写成 'x.avif' 会被
    // 当成真实图片引用去请求，导致 404。
    const AVIF_PROBE = `image-set(url('x') type('image/avif'))`;

    // Desktop rule: url(webp) as the baseline, @supports-gated url(avif) on top.
    // No single-candidate image-set() — that would blank the hero on iOS 16 /
    // Instagram in-app webviews where the declaration is dropped entirely.
    const desktopAvif = avifExists(webpUrl);
    let cssRule = `.${className} { background-image: url('${webpUrl}'); }`;
    if (desktopAvif) {
      cssRule += `\n@supports (background-image: ${AVIF_PROBE}) { .${className} { background-image: url('${desktopAvif}'); } }`;
    }

    // Mobile: smaller 768px variant, same baseline + @supports pattern
    const mobileUrl = mobileWebpExists(jpgUrl);
    if (mobileUrl) {
      cssRule += `\n@media (max-width: ${MOBILE_BREAKPOINT}) { .${className} { background-image: url('${mobileUrl}'); } }`;
      const mobileAvif = avifExists(mobileUrl);
      if (mobileAvif) {
        cssRule += `\n@media (max-width: ${MOBILE_BREAKPOINT}) { @supports (background-image: ${AVIF_PROBE}) { .${className} { background-image: url('${mobileAvif}'); } } }`;
      }
    }

    cssRules.push(cssRule);

    // Update the div: add class, remove inline background-image
    const newAttrs = bg.attrs
      .replace(/(class="[^"]*)/, `$1 ${className}`)
      .replace(/background-image:\s*url\(['"]?[^'")]+['"]?\)\s*;?\s*/, '')
      .replace(/style="\s*"/, ''); // remove empty style attribute

    const newTag = `<div${newAttrs}>`;
    html = html.replace(bg.fullMatch, newTag);
    changed = true;

    if (!firstHeroWebp) {
      firstHeroWebp = webpUrl;
      firstHeroMobileWebp = mobileUrl;
    }
  }

  if (!changed) return false;

  // Inject <style> block before </head>
  if (cssRules.length) {
    const styleBlock = `<style data-hero-styles="1">\n${cssRules.join('\n')}\n</style>`;
    html = html.replace('</head>', `  ${styleBlock}\n</head>`);
  }

  // Inject preload for the first hero image.
  //
  // AVIF 存在时 preload 指向 AVIF 并带 type="image/avif"。两个探针不同源，记录在此：
  //  - preload 的 type 只查 MIME 支持（Chrome 85+ / Safari 16.4+ 支持 AVIF）
  //  - CSS 的 @supports(image-set(type)) 探针更严（Chrome 113+ / Safari 17.2+）
  // 风险窗口 = 支持 AVIF 但不支持 image-set(type) 的浏览器（Chrome 85–112、
  // iOS 16.4–17.1）：这些浏览器会 preload AVIF，随后 CSS 回退 WebP，出现一次
  // 双下载。该窗口在 2026 年占比约 1–3%，且双下载总量 ≈ 77 KB（AVIF 33 + WebP
  // 44），不比单下 WebP 更糟多少。老浏览器（不支持 AVIF）按 HTML 规范跳过
  // preload，走 CSS 回退，零风险。若要彻底消除窗口，可把 preload 换成同步内联
  // JS 用 CSS.supports() 检测同一探针后再插入——目前认为不值这段复杂度。
  if (firstHeroWebp && !html.includes('data-hero-preload')) {
    const desktopAvif = avifExists(firstHeroWebp);
    const desktopPreload = desktopAvif
      ? `<link rel="preload" as="image" type="image/avif" href="${desktopAvif}" fetchpriority="high" media="(min-width: ${MOBILE_BREAKPOINT})" data-hero-preload="1">`
      : `<link rel="preload" as="image" href="${firstHeroWebp}" fetchpriority="high" media="(min-width: ${MOBILE_BREAKPOINT})" data-hero-preload="1">`;
    html = html.replace('</head>', `  ${desktopPreload}\n</head>`);

    if (firstHeroMobileWebp) {
      const mobileAvif = avifExists(firstHeroMobileWebp);
      const mobilePreload = mobileAvif
        ? `<link rel="preload" as="image" type="image/avif" href="${mobileAvif}" fetchpriority="high" media="(max-width: ${MOBILE_BREAKPOINT})" data-hero-preload-mobile="1">`
        : `<link rel="preload" as="image" href="${firstHeroMobileWebp}" fetchpriority="high" media="(max-width: ${MOBILE_BREAKPOINT})" data-hero-preload-mobile="1">`;
      html = html.replace('</head>', `  ${mobilePreload}\n</head>`);
    }
  }

  fs.writeFileSync(filePath, html, 'utf8');
  return true;
}

function walkDir(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  let count = 0;
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      count += walkDir(fullPath);
    } else if (entry.name.endsWith('.html')) {
      if (processFile(fullPath)) count++;
    }
  }
  return count;
}

function heroWebpInject() {
  const count = walkDir(DIST);
  console.log(`   ✅ ${count} pages optimized (WebP + mobile hero + preload)`);
  return count;
}

// Run if called directly
if (require.main === module) {
  heroWebpInject();
}

module.exports = { heroWebpInject };
