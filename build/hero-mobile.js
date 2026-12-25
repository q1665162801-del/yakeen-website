/**
 * build/hero-mobile.js — Generate mobile-sized hero images
 * 
 * Creates 768px wide WebP versions of all hero images for mobile devices.
 * Mobile screens don't need 1920px wide images — 768px is enough at 2x DPR.
 * 
 * Output filename: hero-xxx-mobile.webp (sits alongside original)
 */
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const IMG_DIR = path.join(__dirname, '..', 'images');
const MOBILE_WIDTH = 768; // px — covers most mobile screens at 2x DPR

function isHeroImage(filename) {
  if (!filename.startsWith('hero-')) return false;
  if (!filename.endsWith('.jpg') && !filename.endsWith('.webp')) return false;
  if (filename.includes('-mobile.')) return false; // skip already mobile
  return true;
}

function getBaseName(filename) {
  return filename.replace(/\.(jpg|jpeg|webp)$/i, '');
}

async function processImage(file) {
  const baseName = getBaseName(file);
  const srcPath = path.join(IMG_DIR, file);
  const mobilePath = path.join(IMG_DIR, `${baseName}-mobile.webp`);

  // Skip if mobile version already exists and is newer — but never accept a
  // "-mobile" file whose width drifted above the target. One stale 1280px
  // variant was being grandfathered on the home page (104 KB instead of ~50 KB)
  // purely because its mtime was newer than the source.
  if (fs.existsSync(mobilePath)) {
    const srcMtime = fs.statSync(srcPath).mtimeMs;
    const mobMtime = fs.statSync(mobilePath).mtimeMs;
    if (mobMtime >= srcMtime) {
      try {
        const existing = await sharp(mobilePath).metadata();
        if (existing.width && existing.width <= MOBILE_WIDTH * 1.15) {
          return { skipped: true, reason: 'up-to-date' };
        }
        console.log(`   ↻ ${path.basename(mobilePath)} 宽 ${existing.width}px → 重做为 ${MOBILE_WIDTH}px`);
      } catch (e) {
        // 读不出尺寸就当过期处理，重新生成
      }
    }
  }

  try {
    const metadata = await sharp(srcPath).metadata();
    
    // Only resize if image is wider than mobile target
    if (metadata.width <= MOBILE_WIDTH) {
      return { skipped: true, reason: 'already-small' };
    }

    await sharp(srcPath)
      .resize({ width: MOBILE_WIDTH, withoutEnlargement: true })
      .webp({ quality: 78, effort: 6 })
      .toFile(mobilePath);

    const origSize = fs.statSync(srcPath).size;
    const mobSize = fs.statSync(mobilePath).size;

    return {
      created: true,
      original: Math.round(origSize / 1024),
      mobile: Math.round(mobSize / 1024),
      saved: Math.round(100 - mobSize / origSize * 100),
    };
  } catch (e) {
    return { error: e.message };
  }
}

async function generateMobileHeroes() {
  // Only heroes that a page actually renders as a hero background. A
  // hero-*.jpg kept around solely for og:image must not spawn a -mobile.webp
  // that nothing can ever request.
  const { collectImageRefs } = require('./utils');
  const refs = collectImageRefs();
  const files = fs.readdirSync(IMG_DIR).filter(isHeroImage).filter((f) => refs.hero.has(f));
  console.log(`   Found ${files.length} hero images`);

  let created = 0;
  let skipped = 0;

  for (const file of files) {
    const result = await processImage(file);
    if (result.created) {
      created++;
    } else if (result.skipped) {
      skipped++;
    } else if (result.error) {
      console.log(`   ⚠️  ${file}: ${result.error}`);
    }
  }

  // 尺寸漂移兜底：<picture> 里当首屏图的 hero 不走 refs.hero，它的 -mobile.webp
  // 可能来自早期生成（1280px / 104 KB）。这里按尺寸而不是按引用扫一遍，
  // 凡是宽过 768×1.15 的移动变体一律按原图重做。
  const drift = [];
  for (const f of fs.readdirSync(IMG_DIR)) {
    if (!/-mobile\.webp$/.test(f)) continue;
    const p = path.join(IMG_DIR, f);
    try {
      const meta = await sharp(p).metadata();
      if (meta.width && meta.width > MOBILE_WIDTH * 1.15) drift.push([f, meta.width]);
    } catch (e) { /* 读不出尺寸就跳过 */ }
  }
  for (const [f, width] of drift) {
    const stem = f.replace(/-mobile\.webp$/, '');
    const src = ['.jpg', '.jpeg', '.webp', '.png'].map((e) => path.join(IMG_DIR, stem + e)).find((p) => fs.existsSync(p));
    if (!src) continue;
    try {
      const before = fs.statSync(path.join(IMG_DIR, f)).size;
      await sharp(src).resize({ width: MOBILE_WIDTH, withoutEnlargement: true }).webp({ quality: 78, effort: 6 }).toFile(path.join(IMG_DIR, f));
      const after = fs.statSync(path.join(IMG_DIR, f)).size;
      console.log(`   ↻ ${f} ${width}px → ${MOBILE_WIDTH}px（${Math.round(before / 1024)} KB → ${Math.round(after / 1024)} KB）`);
      created++;
    } catch (e) {
      console.log(`   ⚠️  ${f}: ${e.message}`);
    }
  }

  console.log(`   ✅ ${created} new, ${skipped} existing`);
  return { created, skipped };
}

// Run if called directly
if (require.main === module) {
  generateMobileHeroes();
}

module.exports = { generateMobileHeroes };
