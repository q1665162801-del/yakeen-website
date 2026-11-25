/*
 * Inject Arabic cluster-blocks into 17 AR pages:
 *   6 country pages + 7 product pages + 4 solutions pages
 *
 * Run from yakeen-site/: node _inject-ar-clusters.js
 */

const fs = require('fs');
const path = require('path');

const PAGES = path.join(__dirname, 'src', 'pages');
const ROOT = __dirname;

// ─── AR blog / page paths ───
const B = (slug) => `../blog/${slug}-ar.html`;
const P = (dir) => `../products/${dir}/index-ar.html`;
const P2 = (dir) => `../../products/${dir}/index-ar.html`;
const M = (country) => `../markets/${country}-ar.html`;
const M2 = (country) => `../../markets/${country}-ar.html`;
const S2 = (sol) => `../../solutions/${sol}-ar.html`;
const C = `../certifications-ar.html`;
const C2 = `../../certifications-ar.html`;

const PRODUCTS_AR = [
  ['linear-lighting', 'أنظمة الإضاءة الخطية المخصصة'],
  ['downlights', 'الإضاءة المدمجة المعمارية'],
  ['track-spotlights', 'إضاءة المسار والكشافات'],
  ['surface-ceiling', 'الإضاءة السطحية والسقفية'],
  ['wall-step', 'إضاءة الجدران والدرجات'],
  ['outdoor-landscape', 'الإضاءة الخارجية والمناظر الطبيعية'],
  ['custom-chandeliers', 'الثريات المخصصة'],
];

const COUNTRIES_AR = [
  ['saudi-arabia', 'المملكة العربية السعودية'],
  ['uae', 'الإمارات العربية المتحدة'],
  ['qatar', 'قطر'],
  ['kuwait', 'الكويت'],
  ['oman', 'عُمان'],
  ['bahrain', 'البحرين'],
];

const GCC_COUNTRIES_M2 = COUNTRIES_AR.map(([code, name]) =>
  `      <a href="${M2(code)}">${name}</a>`
).join('\n');

const GCC_COUNTRIES_M = COUNTRIES_AR.map(([code, name]) =>
  `        <a href="${M(code)}">${name}</a>`
).join('\n');

const CERTS_GCC_COMMON = [
  // [blogSlug, label] — use *-ar.html only if file exists, otherwise EN .html
  ['g-mark-certification-guide', 'علامة الخليج (G-Mark)', false],  // no AR blog
  ['saso-certification-guide', 'شهادات ساسو', true],
  ['saber-registration-guide', 'تسجيل سابر', true],
  ['esma-ecas-uae-lighting-guide', 'نظام ECAS الإماراتي', true],
  ['photometric-testing-ies-files', 'الاختبار الضوئي وملفات IES', true],
];

function certLinksForProducts(depth) {
  const prefix = depth === 1 ? '../' : '../../';
  const items = CERTS_GCC_COMMON.map(([slug, label, hasAr]) => {
    const ext = hasAr ? '-ar.html' : '.html';
    return `      <a href="${prefix}blog/${slug}${ext}">${label}</a>`;
  }).join('\n');
  return items + `\n      <a href="${prefix}certifications-ar.html">جميع شهادات دول الخليج</a>`;
}

function certBlockForProducts(depth) {
  const links = certLinksForProducts(depth);
  return `
<section class="cluster-block cluster-block--certs">
    <h3>الشهادات لهذا التركيب</h3>
    <p>كل تركيب مدعوم بالتوافق على مستوى دول مجلس التعاون الخليجي ومؤهل مسبقاً لبرامج الوصول إلى الأسواق الرئيسية.</p>
    <div class="cluster-links">
${links}
    </div>
  </section>`;
}

function countriesBlockForProducts() {
  return `
<section class="cluster-block cluster-block--countries">
    <h3>مُسلَّمة لمشاريع دول الخليج العربي في جميع أنحاء المنطقة</h3>
    <p>نشحن تركيبات معتمدة كاملة مباشرة إلى جميع الدول الأعضاء الست في مجلس التعاون الخليجي مع وثائق جمركية كاملة.</p>
    <div class="cluster-links">
${GCC_COUNTRIES_M2}
    </div>
  </section>`;
}

function solutionsBlockForProducts() {
  return `
<section class="cluster-block cluster-block--solutions">
    <h3>مناسبة لهذه أنواع مشاريع دول الخليج</h3>
    <div class="cluster-links">
      <a href="${S2('hospitality')}">الضيافة والفنادق</a>
      <a href="${S2('retail')}">التجزئة والمطاعم</a>
      <a href="${S2('luxury-residential')}">السكني الفاخر</a>
      <a href="${S2('restaurants-fnb')}">المطاعم والخدمات الغذائية</a>
    </div>
  </section>`;
}

function productsBlockForCountry() {
  const links = PRODUCTS_AR.map(([dir, label]) =>
    `        <a href="${P(dir)}">${label}</a>`
  ).join('\n');
  return `
    <!-- PHASE 4 AR: المنتجات للمشاريع في هذا البلد -->
    <section class="cluster-block cluster-block--products">
      <h3>المنتجات التي نوردها للمشاريع في هذا البلد</h3>
      <p>كل تركيب أدناه مؤهل مسبقاً لتخليص الجمارك ومسجل بنشاط في أنظمة الامتثال ذات الصلة.</p>
      <div class="cluster-links">
${links}
      </div>
    </section>`;
}

// Country-specific cert links (depth=1 from markets/)
const COUNTRY_CERTS = {
  'saudi-arabia': `
    <!-- PHASE 4 AR: الشهادات والوصول إلى السوق للسعودية -->
    <section class="cluster-block cluster-block--certs">
      <h3>الشهادات والوصول إلى السوق للمملكة العربية السعودية</h3>
      <div class="cluster-links">
        <a href="${B('saso-certification-guide')}">دليل شهادات ساسو</a>
        <a href="${B('saso-2902-complete-guide')}">دليل ساسو ٢٩٠٢ الكامل</a>
        <a href="${B('saber-registration-guide')}">دليل تسجيل سابر</a>
        <a href="${B('g-mark-certification-guide')}">علامة الخليج (G-Mark)</a>
        <a href="${C}">جميع شهادات دول الخليج</a>
      </div>
    </section>`,

  'uae': `
    <!-- PHASE 4 AR: الشهادات والوصول إلى السوق للإمارات -->
    <section class="cluster-block cluster-block--certs">
      <h3>الشهادات والوصول إلى السوق لدولة الإمارات العربية المتحدة</h3>
      <div class="cluster-links">
        <a href="${B('esma-ecas-uae-lighting-guide')}">نظام ECAS الإماراتي</a>
        <a href="${B('g-mark-certification-guide')}">علامة الخليج (G-Mark)</a>
        <a href="${B('photometric-testing-ies-files')}">الاختبار الضوئي وملفات IES</a>
        <a href="${C}">جميع شهادات دول الخليج</a>
      </div>
    </section>`,

  'qatar': `
    <!-- PHASE 4 AR: الشهادات والوصول إلى السوق لقطر -->
    <section class="cluster-block cluster-block--certs">
      <h3>الشهادات والوصول إلى السوق لدولة قطر</h3>
      <div class="cluster-links">
        <a href="${B('g-mark-certification-guide')}">علامة الخليج (G-Mark)</a>
        <a href="${B('photometric-testing-ies-files')}">الاختبار الضوئي وملفات IES</a>
        <a href="${C}">جميع شهادات دول الخليج</a>
      </div>
    </section>`,

  'kuwait': `
    <!-- PHASE 4 AR: الشهادات والوصول إلى السوق للكويت -->
    <section class="cluster-block cluster-block--certs">
      <h3>الشهادات والوصول إلى السوق لدولة الكويت</h3>
      <div class="cluster-links">
        <a href="${B('g-mark-certification-guide')}">علامة الخليج (G-Mark)</a>
        <a href="${B('photometric-testing-ies-files')}">الاختبار الضوئي وملفات IES</a>
        <a href="${C}">جميع شهادات دول الخليج</a>
      </div>
    </section>`,

  'oman': `
    <!-- PHASE 4 AR: الشهادات والوصول إلى السوق لعُمان -->
    <section class="cluster-block cluster-block--certs">
      <h3>الشهادات والوصول إلى السوق لسلطنة عُمان</h3>
      <div class="cluster-links">
        <a href="${B('g-mark-certification-guide')}">علامة الخليج (G-Mark)</a>
        <a href="${B('photometric-testing-ies-files')}">الاختبار الضوئي وملفات IES</a>
        <a href="${C}">جميع شهادات دول الخليج</a>
      </div>
    </section>`,

  'bahrain': `
    <!-- PHASE 4 AR: الشهادات والوصول إلى السوق للبحرين -->
    <section class="cluster-block cluster-block--certs">
      <h3>الشهادات والوصول إلى السوق لمملكة البحرين</h3>
      <div class="cluster-links">
        <a href="${B('g-mark-certification-guide')}">علامة الخليج (G-Mark)</a>
        <a href="${B('photometric-testing-ies-files')}">الاختبار الضوئي وملفات IES</a>
        <a href="${C}">جميع شهادات دول الخليج</a>
      </div>
    </section>`,
};

// Products block for solutions pages (depth=1)
function productsBlockForSolutions() {
  const links = PRODUCTS_AR.map(([dir, label]) =>
    `  <a href="${P(dir)}">${label}</a>`
  ).join('\n');
  return `
<!-- PHASE 4 AR: المنتجات لهذا الحل -->
<section class="cluster-block cluster-block--products">
  <h3>المنتجات لهذا الحل</h3>
  <p>عائلات التركيبات المصممة لمواصفات هذا النوع من مشاريع دول الخليج.</p>
  <div class="cluster-links">
${links}
  </div>
</section>`;
}

function countriesBlockForSolutions() {
  return `
<!-- PHASE 4 AR: الأسواق -->
<section class="cluster-block cluster-block--countries">
  <h3>مُسلَّمة في جميع الدول الأعضاء الستة بمجلس التعاون الخليجي</h3>
  <div class="cluster-links">
${GCC_COUNTRIES_M}
  </div>
</section>`;
}

function certsBlockForSolutions() {
  const certLinks = CERTS_GCC_COMMON.map(([slug, label]) =>
    `  <a href="${B(slug)}">${label}</a>`
  ).join('\n');
  return `
<!-- PHASE 4 AR: الشهادات -->
<section class="cluster-block cluster-block--certs">
  <h3>الشهادات التي ندعمها</h3>
  <div class="cluster-links">
${certLinks}
  <a href="${C}">جميع شهادات دول الخليج</a>
  </div>
</section>`;
}

// ─── Insertion helpers ───
function injectAfterLastSection(content, blocks) {
  // Insert cluster-blocks after the LAST </section> in the body
  const idx = content.lastIndexOf('</section>');
  if (idx === -1) return null;
  return content.substring(0, idx) + blocks + '\n' + content.substring(idx);
}

function injectBeforeMarker(content, blocks, marker) {
  const idx = content.indexOf(marker);
  if (idx === -1) return null;
  return content.substring(0, idx) + blocks + '\n' + content.substring(idx);
}

function hasClusterBlocks(content) {
  return content.includes('cluster-block');
}

// ─── Process: 6 Country pages ───
console.log('🏛️  Processing 6 AR country pages...');
for (const [code] of COUNTRIES_AR) {
  const filePath = path.join(PAGES, 'markets', `${code}-ar.html`);
  if (!fs.existsSync(filePath)) { console.log(`  SKIP (not found): ${code}-ar.html`); continue; }
  let content = fs.readFileSync(filePath, 'utf-8');
  
  if (hasClusterBlocks(content)) { console.log(`  SKIP (already has clusters): ${code}-ar.html`); continue; }
  
  const blocks = productsBlockForCountry() + COUNTRY_CERTS[code];
  const updated = injectAfterLastSection(content, blocks);
  if (updated) {
    fs.writeFileSync(filePath, updated, 'utf-8');
    console.log(`  ✅ ${code}-ar.html (+2 blocks)`);
  } else {
    console.log(`  ❌ ${code}-ar.html: no </section> found`);
  }
}

// ─── Process: 7 Product pages ───
console.log('\n💡  Processing 7 AR product pages...');
for (const [dir] of PRODUCTS_AR) {
  const filePath = path.join(PAGES, 'products', dir, 'index-ar.html');
  if (!fs.existsSync(filePath)) { console.log(`  SKIP (not found): ${dir}/index-ar.html`); continue; }
  let content = fs.readFileSync(filePath, 'utf-8');
  
  if (hasClusterBlocks(content)) { console.log(`  SKIP (already has clusters): ${dir}/index-ar.html`); continue; }
  
  const blocks = certBlockForProducts(2) + countriesBlockForProducts() + solutionsBlockForProducts();
  
  // 6 of 7 have <!-- Footer --> marker, custom-chandeliers does NOT
  let updated;
  if (content.includes('<!-- Footer -->')) {
    updated = injectBeforeMarker(content, blocks, '<!-- Footer -->');
  } else {
    updated = injectAfterLastSection(content, blocks);
  }
  
  if (updated) {
    fs.writeFileSync(filePath, updated, 'utf-8');
    console.log(`  ✅ ${dir}/index-ar.html (+3 blocks)`);
  } else {
    console.log(`  ❌ ${dir}/index-ar.html: no insertion point found`);
  }
}

// ─── Process: 4 Solutions pages ───
console.log('\n🎯  Processing 4 AR solutions pages...');
const SOLUTIONS_AR = ['hospitality-ar', 'retail-ar', 'luxury-residential-ar', 'restaurants-fnb-ar'];
for (const sol of SOLUTIONS_AR) {
  const filePath = path.join(PAGES, 'solutions', `${sol}.html`);
  if (!fs.existsSync(filePath)) { console.log(`  SKIP (not found): ${sol}.html`); continue; }
  let content = fs.readFileSync(filePath, 'utf-8');
  
  if (hasClusterBlocks(content)) { console.log(`  SKIP (already has clusters): ${sol}.html`); continue; }
  
  const blocks = productsBlockForSolutions() + countriesBlockForSolutions() + certsBlockForSolutions();
  const updated = injectAfterLastSection(content, blocks);
  
  if (updated) {
    fs.writeFileSync(filePath, updated, 'utf-8');
    console.log(`  ✅ ${sol}.html (+3 blocks)`);
  } else {
    console.log(`  ❌ ${sol}.html: no </section> found`);
  }
}

console.log('\n✅ Done. Now run: node build/index.js');
