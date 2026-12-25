/**
 * build/mobile-avif.js — 给移动端变体补 AVIF 兄弟文件
 *
 * 为什么只做移动端：桌面图不在这次范围内。移动端每种图都会在同一条 media 里
 * 提供两个编码，浏览器按 <source type> 自己挑；AVIF 普遍比同宽 WebP 小
 * 10–20%（实测 768px：hero 40→32 KB，细节图 55→50 KB）。
 *
 * 只处理 >=30 KB 的 *-768.webp / *-mobile.webp —— 小于这个体积的图，
 * 省下的字节还不抵一次额外请求的头部开销。
 *
 * 从**原图**重新编码，不从 webp 二次转码，避免两次有损压缩叠在一起。
 */

const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const IMG_DIR = path.join(__dirname, '..', 'images');
const MIN_BYTES = 30 * 1024;
const WIDTH = 768;
const QUALITY = 60;

const SOURCE_EXTS = ['.jpg', '.jpeg', '.png', '.webp'];

// 从已生成的 dist HTML 里收集 <picture> 移动端 <source> 真正引用的文件名
function referencedMobileSources() {
  const { DIST } = require('./config');
  if (!fs.existsSync(DIST)) return null;
  const set = new Set();
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { walk(p); continue; }
      if (!e.name.endsWith('.html')) continue;
      const html = fs.readFileSync(p, 'utf8');
      for (const m of html.matchAll(/<source[^>]*media="\(max-width:\s*768px\)"[^>]*srcset="([^"]+\.webp)"/g)) {
        set.add(path.basename(m[1]));
      }
    }
  };
  walk(DIST);
  return set;
}

function sourceFor(mobileName) {
  let stem;
  if (/-768\.webp$/.test(mobileName)) stem = mobileName.replace(/-768\.webp$/, '');
  else if (/-mobile\.webp$/.test(mobileName)) stem = mobileName.replace(/-mobile\.webp$/, '');
  else return null;
  for (const ext of SOURCE_EXTS) {
    const candidate = path.join(IMG_DIR, stem + ext);
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

async function processOne(name) {
  const webpPath = path.join(IMG_DIR, name);
  const avifPath = path.join(IMG_DIR, name.replace(/\.webp$/, '.avif'));

  if (fs.existsSync(avifPath)) {
    const webpMtime = fs.statSync(webpPath).mtimeMs;
    const avifMtime = fs.statSync(avifPath).mtimeMs;
    if (avifMtime >= webpMtime) return { skipped: true };
  }

  const src = sourceFor(name);
  if (!src) return { skipped: true, reason: 'no-source' };

  try {
    const meta = await sharp(src).metadata();
    const pipeline = sharp(src);
    if (meta.width && meta.width > WIDTH) pipeline.resize({ width: WIDTH, withoutEnlargement: true });
    await pipeline.avif({ quality: QUALITY, effort: 6 }).toFile(avifPath);
    const before = fs.statSync(webpPath).size;
    const after = fs.statSync(avifPath).size;
    return { created: true, before, after };
  } catch (e) {
    return { error: e.message };
  }
}

async function generateMobileAvif() {
  if (!fs.existsSync(IMG_DIR)) return { created: 0 };

  // 只给「真的会出现在 <picture> 移动端 <source> 里」的图生成 AVIF。
  // .hero-bg 这条线用的是 CSS 背景，浏览器无法按 type 选择，生成了也没人能请求。
  const referenced = referencedMobileSources();

  const files = fs
    .readdirSync(IMG_DIR)
    .filter((f) => /(-768|-mobile)\.webp$/.test(f))
    .filter((f) => referenced === null || referenced.has(f))
    .filter((f) => fs.statSync(path.join(IMG_DIR, f)).size >= MIN_BYTES);

  let created = 0;
  let skipped = 0;
  let saved = 0;

  for (const f of files) {
    const r = await processOne(f);
    if (r.created) {
      created++;
      saved += r.before - r.after;
    } else if (r.skipped) skipped++;
    else if (r.error) console.log(`   ⚠️  ${f}: ${r.error}`);
  }

  console.log(`   ✅ ${created} 个移动端 AVIF，${skipped} 个已存在（节省 ≈${Math.round(saved / 1024)} KB）`);
  return { created, skipped };
}

if (require.main === module) generateMobileAvif();

module.exports = { generateMobileAvif };
