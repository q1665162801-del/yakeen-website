/**
 * Repairs hero image references that point at a .jpg while only a .webp exists.
 * Pages rendered a background-image for a file that was never in /images, so the
 * hero 404'd on 404, faq, blog index, studio and both start-project variants.
 * Only rewrites when the .jpg is genuinely absent and the .webp is present.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const PAGES = path.join(ROOT, 'src', 'pages');
const IMAGES = path.join(ROOT, 'images');

function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (entry.name.endsWith('.html')) out.push(full);
  }
  return out;
}

const changed = [];
for (const file of walk(PAGES)) {
  const src = fs.readFileSync(file, 'utf8');
  let next = src;
  const refs = [...src.matchAll(/\/images\/([A-Za-z0-9._-]+)\.jpg/g)];
  const seen = new Set();
  for (const m of refs) {
    const base = m[1];
    if (seen.has(base)) continue;
    seen.add(base);
    const hasJpg = fs.existsSync(path.join(IMAGES, base + '.jpg'));
    const hasWebp = fs.existsSync(path.join(IMAGES, base + '.webp'));
    if (!hasJpg && hasWebp) {
      next = next.split('/images/' + base + '.jpg').join('/images/' + base + '.webp');
    }
  }
  if (next !== src) {
    fs.writeFileSync(file, next);
    changed.push(path.relative(ROOT, file));
  }
}

console.log('Repaired hero references in ' + changed.length + ' file(s):');
for (const f of changed) console.log('  ' + f);
