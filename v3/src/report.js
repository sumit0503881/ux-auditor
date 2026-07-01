#!/usr/bin/env node
// Generates report.html (and other forwarding artifacts) from a crawl.json.
//
// Usage:
//   node v3/src/report.js path/to/output/<run-dir>

import fs from 'node:fs/promises';
import path from 'node:path';
import { generate } from './reporters/html.js';

async function main() {
  const runDir = process.argv[2];
  if (!runDir) {
    console.error('Usage: node v3/src/report.js <run-dir>');
    process.exit(1);
  }
  const crawlPath = path.join(runDir, 'crawl.json');
  const crawl = JSON.parse(await fs.readFile(crawlPath, 'utf8'));
  const outPath = path.join(runDir, 'report.html');
  await generate(crawl, outPath);
  console.log(`Report: ${outPath}`);
}

main().catch((err) => { console.error('FATAL:', err); process.exit(1); });
