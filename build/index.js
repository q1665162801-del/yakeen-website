/**
 * build/index.js — Main build orchestrator
 * 
 * Architecture:
 *   config.js    — paths and constants (CSS + JS bundles)
 *   utils.js     — shared helpers (file I/O, walk, front-matter, render)
 *   css.js       — CSS concatenation builder
 *   js.js        — JS bundle builder (concatenate modular source files)
 *   jsonld.js    — JSON-LD schema + GEO meta builders
 *   images.js    — image optimization (WebP, lazy load, dimensions)
 *   nav.js       — navigation renderer (data-driven from nav.json)
 *   page.js      — single page builder + template loader
 *   sitemap.js   — sitemap.xml generator
 * 
 * Usage: node build.js (or node build/index.js)
 */
const fs = require('fs');
const path = require('path');

const { ROOT, DIST, PAGES, STATIC_DIRS, ROOT_FILES } = require('./config');
const { walkDir, copyDir } = require('./utils');
const { buildCSS, purgeCSSFile } = require('./css');
const { buildJS } = require('./js');
const { loadTemplates, buildPage } = require('./page');
const { buildSitemap } = require('./sitemap');

async function build() {
  console.log('🏗️  Yakeen Lighting — Static Site Builder\n');

  // Clean dist
  if (fs.existsSync(DIST)) {
    fs.rmSync(DIST, { recursive: true, force: true });
  }
  fs.mkdirSync(DIST, { recursive: true });

  // Load templates
  const templates = loadTemplates();
  const tplCount = Object.keys(templates).length;
  console.log(`📦 Loaded ${tplCount} templates: ${Object.keys(templates).join(', ')}`);

  // Build concatenated CSS from modular source files (must be before pages — pages reference the hashed filename)
  const { cssFile, rtlCssFile } = await buildCSS();

  // Build concatenated JS bundle with content hash (must be before pages — pages reference the hashed filename)
  const jsFile = buildJS();

  // Generate 768px WebP variants for content images before pages are rendered,
  // so build/images.js can reference them in the mobile <source> element.
  console.log('\n📱  Generating mobile image variants...');
  const { generateMobileImages } = require('./responsive-images');
  await generateMobileImages();

  // Build pages (needs cssFile for cache-busted CSS reference)
  const pageFiles = walkDir(PAGES, '.html');
  const built = [];

  for (const page of pageFiles) {
    try {
      const result = buildPage(page, templates, { cssFile, jsFile, rtlCssFile });
      built.push(result);
    } catch (e) {
      console.error(`❌ Failed to build ${path.relative(PAGES, page)}:`, e.message);
      console.error(`\n❌ Build aborted — fix the page error and rebuild.`);
      process.exit(1);
    }
  }

  console.log(`\n📄 Built ${built.length} pages`);

  // Normalize hero image sources BEFORE they are copied into dist/.
  // Guarantees no desktop WebP is ever heavier/wider than its JPG sibling.
  console.log('\n🖼️  Normalizing hero image sources...');
  const { optimizeHeroes } = require('./optimize-hero');
  await optimizeHeroes();

  // Generate mobile-sized hero images (768px WebP) — also before the copy so
  // freshly created variants land in dist/ (previously ran after, so new heroes
  // never got their mobile version published).
  console.log('\n📱  Generating mobile hero images...');
  const { generateMobileHeroes } = require('./hero-mobile');
  await generateMobileHeroes();

  // AVIF siblings for the heavy mobile variants (>=30 KB). Runs on images/
  // before the static copy so the new files land in dist/ with everything else.
  console.log('\n🗜️  Generating mobile AVIF variants...');
  const { generateMobileAvif } = require('./mobile-avif');
  await generateMobileAvif();

  // Copy static asset directories
  for (const dir of STATIC_DIRS) {
    const srcDir = path.join(ROOT, dir);
    if (fs.existsSync(srcDir)) {
      copyDir(srcDir, path.join(DIST, dir));
      console.log(`📁 Copied ${dir}/`);
    }
  }

  // Copy root-level static files
  for (const file of ROOT_FILES) {
    const srcFile = path.join(ROOT, file);
    if (fs.existsSync(srcFile)) {
      fs.copyFileSync(srcFile, path.join(DIST, file));
      console.log(`📄 Copied ${file}`);
    }
  }

  // Auto-generate sitemap.xml
  buildSitemap(built);

  // Render the canonical entity facts into both outputs that quote them:
  // /what-is-yakeen and llms.txt. Single source is src/data/entity.json.
  console.log('\n🧾  Rendering entity facts...');
  const { buildEntity } = require('./entity');
  buildEntity();

  // Build internal link network (SEO) — must be BEFORE PurgeCSS
  // so injected CSS classes are preserved in the purged stylesheet
  console.log('\n🔗 Building internal link network...');
  const { buildInternalLinks } = require('./internal-links');
  buildInternalLinks();

  // Consolidate all per-page JSON-LD blocks into a single @graph
  console.log('\n🧩  Consolidating JSON-LD into @graph...');
  const { consolidateSchemaGraph } = require('./schema-graph');
  consolidateSchemaGraph();

  // Publish the machine-readable reference dataset
  console.log('\n📦  Publishing reference dataset...');
  const { copyReferenceData } = require('./reference-data');
  copyReferenceData();

  // RSS feeds (EN + AR)
  console.log('\n📡  Building RSS feeds...');
  const { buildFeeds } = require('./feed');
  buildFeeds();

  // Skip PurgeCSS — CSS is ~50KB, saving ~25KB is not worth the ongoing risk
  // of PurgeCSS incorrectly removing selectors that ARE used in HTML.
  console.log('\n🧹 PurgeCSS — skipped (CSS small enough, purge risk > benefit)');
  const finalCssFile = cssFile;

  // Update all HTML files to reference the final (purged) CSS filename
  if (finalCssFile !== cssFile) {
    let updated = 0;
    const allHtml = walkDir(DIST, '.html');
    for (const htmlFile of allHtml) {
      let content = fs.readFileSync(htmlFile, 'utf-8');
      if (content.includes(cssFile)) {
        content = content.replace(new RegExp(cssFile.replace(/\./g, '\\.'), 'g'), finalCssFile);
        fs.writeFileSync(htmlFile, content);
        updated++;
      }
    }
    console.log(`   Updated ${updated} HTML files → ${finalCssFile}`);
  }

  // Inject WebP + mobile responsive into hero background images
  console.log('\n🖼️  Injecting WebP hero backgrounds...');
  const { heroWebpInject } = require('./hero-webp');
  heroWebpInject();

  // <picture> heroes (home, AR home, 21 articles) never got a preload — the
  // browser only discovered the LCP image after parsing the body. Must run after
  // picture-avif.js (so the preload points at the AVIF the browser will pick)
  // and before hash-assets.js.
  console.log('\n🗜️  Injecting mobile AVIF sources...');
  const { pictureAvif } = require('./picture-avif');
  pictureAvif();

  console.log('\n⚡  Preloading <picture> hero images...');
  const { heroPicturePreload } = require('./hero-picture-preload');
  heroPicturePreload();

  // Mark below-the-fold background images for lazy loading
  console.log('\n🐢  Marking below-the-fold background images for lazy loading...');
  const { bgLazyMark } = require('./bg-lazy');
  bgLazyMark();

  // Inject lazy-loader JS into pages that have lazy-bg elements
  console.log('\n⚡  Injecting background-image lazy loader...');
  const { injectLazyLoader } = require('./bg-lazy-inject');
  injectLazyLoader();

  // Content-hashed image filenames — MUST run after every HTML transform above,
  // so no later step can reintroduce an un-hashed /images/ reference.
  console.log('\n🔑  Hashing image filenames...');
  const { hashAssets } = require('./hash-assets');
  const hashStats = hashAssets();
  console.log(
    `   ✅ ${hashStats.renamed} 个图片改名，${hashStats.rewrote} 个文件引用已改写（${hashStats.orphans} 个未被引用）`
  );

  // Serve each page group only the CSS it actually uses. Must run after
  // hash-assets.js (the URLs inside the CSS are already hashed) and it owns the
  // final stylesheet filename from here on.
  console.log('\n🎯  Grouping CSS per page family...');
  const { applyCSSGroups } = require('./css-groups');
  await applyCSSGroups(cssFile);

  // Full-text corpus for LLM retrieval (companion to llms.txt)
  console.log('\n📚  Building llms-full.txt...');
  const { buildLlmsFull } = require('./llms-full');
  buildLlmsFull();

  // Arabic LLM index (companion to llms.txt) — generated before audit so the
  // head links to /llms-ar.txt resolve during link checking.
  const { buildLlmsAr } = require('./llms-ar');
  buildLlmsAr();

  // Stats
  const distSize = walkDir(DIST).reduce((sum, f) => sum + fs.statSync(f).size, 0);

  console.log(`\n✅ Build complete! Output: dist/ (${(distSize / 1024).toFixed(1)} KB)`);
  console.log(`\n📊 Breakdown:`);
  console.log(`   Pages:     ${built.length}`);
  console.log(`   Templates: ${tplCount}`);
  console.log(`   Static:    ${STATIC_DIRS.filter(d => fs.existsSync(path.join(ROOT, d))).length} dirs`);

  // Build audit (quality gates)
  console.log('\n🔍 Running build audit...');
  try {
    const { runAudit } = require('../scripts/audit-build.js');
    const result = runAudit();
    if (result.errors > 0) {
      console.log(`\n❌ Audit failed with ${result.errors} error(s). Build aborted.`);
      process.exit(1);
    }
  } catch (e) {
    // A crashing gate must never look like a passing gate. Swallowing this
    // error once let a broken audit ship silently (PRINCIPLES §6.4).
    console.log(`\n❌ Audit script crashed: ${e.message}`);
    console.log('   The design-system gate could not run — refusing to report a green build.');
    process.exit(1);
  }

  return built;
}

// Run if called directly
if (require.main === module) {
  build();
}

module.exports = { build };
