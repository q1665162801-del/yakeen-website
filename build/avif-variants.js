/**
 * build/avif-variants.js — 生成 AVIF 兄弟文件（移动端 + 桌面 + hero）
 *
 * 三组目标，判定口径各不相同：
 *   1. <picture> 移动源（media 768 的 srcset）—— >=30 KB 就做，768 宽
 *   2. <picture> 桌面源（无 media 的 srcset）—— >=80 KB 才做，保持原宽
 *      桌面/平板（769–1024px）拿的就是这批图，产品页单页可到 1.8 MB
 *   3. .hero-bg CSS 背景（hero-webp.js 用 @supports 切换）—— 桌面 + 移动各一份
 *
 * 硬规则：生成后若 AVIF >= 同宽 WebP，直接删掉。大尺寸 WebP 已经压得很好，
 * 留一个更大的 AVIF 只会让 @supports / <source> 选到更差的编码。
 *
 * 编码一律从原图起手，不从 WebP 二次转码，避免两次有损压缩叠加。
 */

const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const IMG_DIR = path.join(__dirname, '..', 'images');
const MOBILE_MIN = 30 * 1024;
const DESKTOP_MIN = 80 * 1024;
const MOBILE_WIDTH = 768;
const MOBILE_QUALITY = 60;
const DESKTOP_QUALITY = 62;

const SOURCE_EXTS = ['.jpg', '.jpeg', '.png', '.webp'];

const stripHash = (f) => f.replace(/\.[0-9a-f]{8}(\.webp)$/i, '$1');

// 从已生成的 dist HTML 里收集 <source> 真正引用的文件名（去掉内容哈希）
function referencedSources() {
  const { DIST } = require('./config');
  const desktop = new Set();
  const mobile = new Set();
  if (!fs.existsSync(DIST)) return { desktop, mobile };

  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { walk(p); continue; }
      if (!e.name.endsWith('.html')) continue;
      const html = fs.readFileSync(p, 'utf8');
      for (const m of html.matchAll(/<source([^>]*)>/g)) {
        const attrs = m[1];
        const src = attrs.match(/srcset="([^"]+)"/);
        if (!src || !/\.webp/.test(src[1])) continue;
        const base = stripHash(path.basename(src[1].split(/\s+/)[0]));
        if (/media="\(max-width:\s*768px\)"/.test(attrs)) mobile.add(base);
        else desktop.add(base);
      }
    }
  };
  walk(DIST);
  return { desktop, mobile };
}

// .hero-bg 那条线不走 <source>，从 collectImageRefs 拿
function heroWebps() {
  const { collectImageRefs } = require('./utils');
  const refs = collectImageRefs();
  const out = new Set();
  for (const jpg of refs.hero) {
    const stem = jpg.replace(/\.(jpg|jpeg|png)$/i, '');
    for (const name of [stem + '.webp', stem + '-mobile.webp']) {
      if (fs.existsSync(path.join(IMG_DIR, name))) out.add(name);
    }
  }
  return out;
}

function sourceFor(name) {
  let stem;
  if (/-768\.webp$/.test(name)) stem = name.replace(/-768\.webp$/, '');
  else if (/-mobile\.webp$/.test(name)) stem = name.replace(/-mobile\.webp$/, '');
  else stem = name.replace(/\.webp$/, '');

  for (const ext of SOURCE_EXTS) {
    const candidate = path.join(IMG_DIR, stem + ext);
    if (!fs.existsSync(candidate)) continue;
    // 同名 webp 是自己，拿它就等于二次转码
    if (path.resolve(candidate) === path.resolve(path.join(IMG_DIR, name))) continue;
    return candidate;
  }
  return null;
}

async function processOne(name, isMobile) {
  const webpPath = path.join(IMG_DIR, name);
  const avifPath = path.join(IMG_DIR, name.replace(/\.webp$/, '.avif'));
  const before = fs.statSync(webpPath).size;

  if (fs.existsSync(avifPath)) {
    const webpMtime = fs.statSync(webpPath).mtimeMs;
    const avifMtime = fs.statSync(avifPath).mtimeMs;
    if (avifMtime >= webpMtime) {
      // 已存在也要复核体积，不能靠 mtime 永久豁免一个更大的 AVIF
      if (fs.statSync(avifPath).size >= before) {
        fs.unlinkSync(avifPath);
        return { skipped: true, reason: 'larger-than-webp' };
      }
      return { skipped: true };
    }
  }

  const src = sourceFor(name);
  if (!src) return { skipped: true, reason: 'no-source' };

  try {
    const pipeline = sharp(src);
    if (isMobile) {
      const meta = await sharp(src).metadata();
      if (meta.width && meta.width > MOBILE_WIDTH) pipeline.resize({ width: MOBILE_WIDTH, withoutEnlargement: true });
    }
    await pipeline
      .avif({ quality: isMobile ? MOBILE_QUALITY : DESKTOP_QUALITY, effort: 6 })
      .toFile(avifPath);

    const after = fs.statSync(avifPath).size;
    if (after >= before) {
      fs.unlinkSync(avifPath);
      return { skipped: true, reason: 'larger-than-webp', before, after };
    }
    return { created: true, before, after };
  } catch (e) {
    return { error: e.message };
  }
}

async function generateAvifVariants() {
  if (!fs.existsSync(IMG_DIR)) return { created: 0 };

  const { desktop, mobile } = referencedSources();
  const heroes = heroWebps();

  const targets = new Map(); // name -> isMobile
  for (const f of mobile) {
    const p = path.join(IMG_DIR, f);
    if (fs.existsSync(p) && fs.statSync(p).size >= MOBILE_MIN) targets.set(f, true);
  }
  for (const f of desktop) {
    const p = path.join(IMG_DIR, f);
    if (fs.existsSync(p) && fs.statSync(p).size >= DESKTOP_MIN) targets.set(f, false);
  }
  for (const f of heroes) {
    const p = path.join(IMG_DIR, f);
    if (!fs.existsSync(p)) continue;
    const isMobile = /(-768|-mobile)\.webp$/.test(f);
    if (fs.statSync(p).size >= (isMobile ? MOBILE_MIN : DESKTOP_MIN)) targets.set(f, isMobile);
  }

  let created = 0;
  let skipped = 0;
  let saved = 0;

  for (const [f, isMobile] of targets) {
    const r = await processOne(f, isMobile);
    if (r.created) {
      created++;
      saved += r.before - r.after;
    } else if (r.skipped) skipped++;
    else if (r.error) console.log(`   ⚠️  ${f}: ${r.error}`);
  }

  console.log(`   ✅ ${created} 个 AVIF（目标 ${targets.size}），${skipped} 个跳过（已存在或比 WebP 大），节省 ≈${Math.round(saved / 1024)} KB`);
  return { created, skipped };
}

if (require.main === module) generateAvifVariants();

module.exports = { generateAvifVariants };
