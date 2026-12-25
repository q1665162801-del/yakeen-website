/**
 * build/picture-avif.js — 在移动端 <source> 前面插入 AVIF
 *
 * 只改一种结构：`<source media="(max-width: 768px)" srcset="x.webp" type="image/webp">`。
 * 若 images/ 里存在同名 .avif，就在它前面插一条 type="image/avif" 的同尺寸源。
 * 不支持的浏览器按浏览器的规则直接忽略该 <source>，仍然拿 WebP。
 *
 * 必须在 hash-assets.js 之前跑，让新插入的 URL 一起被内容哈希改写。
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

function avifExists(webpUrl) {
  const avifUrl = webpUrl.replace(/\.webp$/, '.avif');
  const rel = avifUrl.replace(/^(\.\.\/)+/, '').replace(/^\//, '');
  return fs.existsSync(path.join(DIST, rel)) ? avifUrl : null;
}

const MOBILE_SOURCE = /<source\s+media="\(max-width:\s*768px\)"\s+srcset="([^"]+\.webp)"\s+type="image\/webp"\s*>/g;
// 桌面源没有 media 属性，srcset 紧跟 <source，这是和移动源唯一可靠的区分点
const DESKTOP_SOURCE = /<source\s+srcset="([^"]+\.webp)"\s+type="image\/webp"\s*>/g;

function pictureAvif() {
  if (!fs.existsSync(DIST)) return { injected: 0 };

  let injected = 0;
  for (const file of walk(DIST)) {
    const html = fs.readFileSync(file, 'utf-8');
    if (!html.includes('type="image/webp"')) continue;

    let changed = false;

    // 移动源：插入 768px 的 AVIF
    let next = html.replace(MOBILE_SOURCE, (tag, srcset) => {
      const avif = avifExists(srcset);
      if (!avif) return tag;
      // Guard 按"这张图"判断，不能按整页判断——hero preload 里的
      // type="image/avif" 会让整页都含 avif 字符串，但那不代表这张
      // content 图的 avif <source> 已插入。
      if (html.includes(`"${avif}"`)) return tag;
      changed = true;
      return (
        `<source media="(max-width: 768px)" srcset="${avif}" type="image/avif">` +
        `\n    <source media="(max-width: 768px)" srcset="${srcset}" type="image/webp">`
      );
    });

    // 桌面源：插入原宽的 AVIF（桌面与 769–1024px 平板档吃这条）
    next = next.replace(DESKTOP_SOURCE, (tag, srcset) => {
      const avif = avifExists(srcset);
      if (!avif) return tag;
      if (next.includes(`"${avif}"`)) return tag;
      changed = true;
      return `<source srcset="${avif}" type="image/avif">\n    ${tag}`;
    });

    if (changed) {
      fs.writeFileSync(file, next);
      injected++;
    }
  }

  console.log(`   ✅ ${injected} 个页面插入 AVIF 源（移动 + 桌面）`);
  return { injected };
}

if (require.main === module) pictureAvif();

module.exports = { pictureAvif };
