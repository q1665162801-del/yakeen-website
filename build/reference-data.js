/**
 * build/reference-data.js — publish the structured reference dataset as a
 * machine-readable JSON file at /data/gcc-lighting-reference.json.
 *
 * Source of truth: src/data/gcc-lighting-reference.json (validated on copy).
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'src', 'data', 'gcc-lighting-reference.json');
const OUT_DIR = path.join(ROOT, 'dist', 'data');
const OUT = path.join(OUT_DIR, 'gcc-lighting-reference.json');

function copyReferenceData() {
  const raw = fs.readFileSync(SRC, 'utf8');
  JSON.parse(raw); // fail the build if the dataset is not valid JSON
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(OUT, raw, 'utf8');
  console.log(`   ✅ Reference dataset: /data/gcc-lighting-reference.json (${(raw.length / 1024).toFixed(1)} KB)`);
}

module.exports = { copyReferenceData };

if (require.main === module) copyReferenceData();
