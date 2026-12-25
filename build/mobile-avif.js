/**
 * build/mobile-avif.js — 生成 AVIF 兄弟文件（移动端 + hero 桌面）
 *
 * 移动端（<picture> 路线）：AVIF 在同一条 media 里作为 type="image/avif" 源，
 * 浏览器自选；实测 768px hero 40→32 KB、细节图 55→50 KB。
 *
 * Hero（.hero-bg CSS 路线）：CSS 无法做 <source type> 选择，hero-webp.js 会生成
 *   .hero-bg-N{background-image:url(x.webp)}                       ← 老浏览器回退
 *   .hero-bg-N{background-image:image-set(url(x.avif) type("image/avif"), url(x.webp) type("image/webp"))}
 * 本脚本负责提供这两个 URL 里需要的 x.avif（桌面 + 移动各一份）。
 *
 * 只处理 >=30 KB 的图。更小的图省的字节不抵额外文件开销。
 * 从原图重新编码，不从 webp 二次转码，避免两次有损压缩叠加。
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

// hero 线：refs.hero 里每张 hero-xxx.jpg 的桌面 webp 和 -mobile.webp 都要 AVIF
function heroWebps() {
  const { collectImageRefs } = require('./utils');
  const refs = collectImageRefs();
  const out = new Set();
  for (const jpg of refs.hero) {
    const stem = jpg.replace(/\.(jpg|jpeg|png)$/i, '');
    const desktop = stem + '.webp';
    const mobile = stem + '-mobile.webp';
    if (fs.existsSync(path.join(IMG_DIR, desktop))) out.add(desktop);
    if (fs.existsSync(path.join(IMG_DIR, mobile))) out.add(mobile);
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
    // 不允许把同名 webp 当源——那是自己，会踩成二次转码
    if (path.resolve(candidate) === path.resolve(path.join(IMG_DIR, name))) continue;
    return candidate;
  }
  return null;
}

async function processOne(name) {
  const webpPath = path.join(IMG_DIR, name);
  const avifPath = path.join(IMG_DIR, name.replace(/\.webp$/, '.avif'));

  if (fs.existsSync(avifPath)) {
    const webpMtime = fs.statSync(webpPath).mtimeMs;
    const avifMtime = fs.statSync(avifPath).mtimeMs;
    if (avifMtime >= webpMtime) {
      // 已存在且比 webp 新：也要复核它真的更小。上一版规则可能留下了
      // 一个比 webp 还大的 avif，不能靠 mtime 把它永久豁免掉。
      const before = fs.statSync(webpPath).size;
      const after = fs.statSync(avifPath).size;
      if (after >= before) {
        fs.unlinkSync(avifPath);
        return { skipped: true, reason: 'larger-than-webp', before, after };
      }
      return { skipped: true };
    }
  }

  const src = sourceFor(name);
  if (!src) return { skipped: true, reason: 'no-source' };

  try {
    const isMobile = /(-768|-mobile)\.webp$/.test(name);
    const meta = await sharp(src).metadata();
    const pipeline = sharp(src);
    if (isMobile && meta.width && meta.width > WIDTH) pipeline.resize({ width: WIDTH, withoutEnlargement: true });
    await pipeline.avif({ quality: QUALITY, effort: 6 }).toFile(avifPath);
    const before = fs.statSync(webpPath).size;
    const after = fs.statSync(avifPath).size;
    // 硬规则：AVIF 只有在真正省字节时才允许存在。桌面 hero 这类大图，
    // WebP 已经压得很好，AVIF 反而膨胀（实测 30 个文件 avif >= webp），
    // 留着一个更大的 avif 只会让 image-set/@supports 选到更差的编码。
    if (after >= before) {
      fs.unlinkSync(avifPath);
      return { skipped: true, reason: 'larger-than-webp', before, after };
    }
    return { created: true, before, after };
  } catch (e) {
    return { error: e.message };
  }
}

async function generateMobileAvif() {
  if (!fs.existsSync(IMG_DIR)) return { created: 0 };

  const referenced = referencedMobileSources();
  const heroes = heroWebps();

  const files = fs
    .readdirSync(IMG_DIR)
    .filter((f) => /\.webp$/.test(f))
    .filter((f) => {
      // hero 桌面 + hero 移动 + 被 picture 引用的 768 变体
      if (heroes.has(f)) return true;
      if (!/(-768|-mobile)\.webp$/.test(f)) return false;
      return referenced === null || referenced.has(f);
    })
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

  console.log(`   ✅ ${created} 个 AVIF，${skipped} 个已存在（节省 ≈${Math.round(saved / 1024)} KB）`);
  return { created, skipped };
}

if (require.main === module) generateMobileAvif();

module.exports = { generateMobileAvif };
