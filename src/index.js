#!/usr/bin/env node
import { Command } from 'commander';
import chalk from 'chalk';
import ora from 'ora';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { crawlApp } from './crawler/spa-crawler.js';
import { auditBrokenLinks } from './auditors/broken-links.js';
import { auditConsoleErrors } from './auditors/console-errors.js';
import { auditAccessibility } from './auditors/accessibility.js';
import { auditPerformance } from './auditors/performance.js';
import { auditSeo } from './auditors/seo.js';
import { auditUxHeuristics } from './auditors/ux-heuristics.js';
import { runConversionChecklist } from './checks/conversion-checklist.js';
import { dedupeAndCluster, reproductionPacket } from './translate/dedupe.js';
import { translateFinding } from './translate/business-language.js';
import { runPlaybook } from './ai/pm-playbook.js';
import { getStaticAnalysis } from './ai/static-pm-analysis.js';
import { PmAnalyzer, pmFindingToInternal } from './ai/pm-analyzer.js';
import { generateAppReport } from './reporters/html-reporter.js';
import { generateComparisonReport } from './reporters/comparison-reporter.js';
import { generateMarkdownReports } from './reporters/markdown-reports.js';
import { log } from './utils/logger.js';
import { safeFilename } from './utils/url-utils.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function timestamp() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

async function loadConfig(configPath) {
  const raw = await fs.readFile(configPath, 'utf8');
  return JSON.parse(raw);
}

function buildSingleAppConfig(opts) {
  const seeds = (opts.seeds || '').split(',').map((s) => s.trim()).filter(Boolean);
  return {
    settings: {
      max_pages_per_app: opts.maxPages,
      timeout_ms: 30000,
      spa_wait_ms: 3000,
      viewports: {
        desktop: { width: 1440, height: 900 },
        mobile: { width: 375, height: 812, deviceScaleFactor: 3 },
      },
      claude_api: {
        model: 'claude-opus-4-7',
        max_tokens: 4096,
        requests_per_minute: 5,
      },
    },
    apps: [{
      name: opts.name,
      url: opts.url,
      built_by: '',
      seed_paths: seeds.length ? seeds : ['/'],
      location: { city: 'New Delhi', pincode: '110001' },
    }],
  };
}

async function auditPage(pageReport, ai, appName) {
  const findings = [];
  const auditors = [
    ['broken-links', auditBrokenLinks],
    ['console', auditConsoleErrors],
    ['a11y', auditAccessibility],
    ['perf', auditPerformance],
    ['seo', auditSeo],
    ['ux', auditUxHeuristics],
  ];
  for (const [name, fn] of auditors) {
    try {
      const out = await fn(pageReport);
      findings.push(...out);
    } catch (err) {
      log.warn(`Auditor ${name} crashed on ${pageReport.url}: ${err.message}`);
    }
  }
  pageReport.findings = findings;

  // Conversion checklist runs while page is still open
  try {
    pageReport.checklistResults = await runConversionChecklist(pageReport);
  } catch (err) {
    log.warn(`Checklist crashed on ${pageReport.url}: ${err.message}`);
    pageReport.checklistResults = [];
  }

  // AI PM analysis (if available)
  if (ai) {
    try {
      const desktop = pageReport.screenshots?.desktop?.viewport;
      const mobile = pageReport.screenshots?.mobile?.viewport;
      if (desktop || mobile) {
        const analysis = await ai.analyzePage({
          appName,
          pageUrl: pageReport.url,
          desktopShot: desktop,
          mobileShot: mobile,
          contextFindings: findings.slice(0, 10),
          checklistSummary: pageReport.checklistResults
            .filter((c) => c.status === 'fail' || c.status === 'partial')
            .map((c) => `${c.title}: ${c.evidence}`)
            .slice(0, 8),
        });
        pageReport.aiAnalysis = analysis;
        if (analysis && !analysis.error) {
          for (const f of analysis.findings || []) {
            findings.push(pmFindingToInternal(f));
          }
        }
      }
    } catch (err) {
      log.warn(`AI analyzer crashed on ${pageReport.url}: ${err.message}`);
    }
  }
}

function stripPageReportForJson(p) {
  const { page, html, ...rest } = p;
  return rest;
}

function aggregatePmObservations({ pages, appName, useStatic, aiPresent }) {
  const allChecklist = pages.flatMap((p) => p.checklistResults || []);
  const perfMax = pages.reduce(
    (acc, p) => ({
      lcp: Math.max(acc.lcp, p.perf?.lcp || 0),
      cls: Math.max(acc.cls, p.perf?.cls || 0),
    }),
    { lcp: 0, cls: 0 }
  );

  const playbook = runPlaybook(allChecklist, perfMax);

  const aiFindings = [];
  const aiHypotheses = [];
  const aiQuickWins = [];
  for (const p of pages) {
    if (p.aiAnalysis && !p.aiAnalysis.error) {
      for (const f of p.aiAnalysis.findings || []) aiFindings.push({ ...f, source: 'ai', pageUrl: p.url });
      for (const h of p.aiAnalysis.hypotheses || []) aiHypotheses.push({ ...h, source: 'ai', pageUrl: p.url });
      for (const w of p.aiAnalysis.quick_wins || []) aiQuickWins.push({ text: w, source: 'ai', pageUrl: p.url });
    }
  }

  const staticAnalysis = useStatic ? getStaticAnalysis(appName) : null;

  const findings = [];
  const hypotheses = [];
  const quickWins = [];

  if (staticAnalysis) {
    for (const f of staticAnalysis.findings || []) findings.push({ ...f, source: 'static' });
    for (const h of staticAnalysis.hypotheses || []) hypotheses.push({ ...h, source: 'static' });
    for (const w of staticAnalysis.quick_wins || []) quickWins.push({ text: w, source: 'static', pageUrl: '' });
  }

  for (const p of playbook) {
    if (p.type === 'FINDING') findings.push({ ...p, source: 'playbook' });
    else if (p.type === 'HYPOTHESIS') hypotheses.push({ ...p, source: 'playbook' });
  }

  findings.push(...aiFindings);
  hypotheses.push(...aiHypotheses);
  quickWins.push(...aiQuickWins);

  // Dedupe by title — prefer richer source (static > ai > playbook)
  const sourceRank = { static: 3, ai: 2, playbook: 1 };
  const dedupBy = (items) => {
    const byKey = new Map();
    const STOP = /\b(the|a|an|on|in|of|to|for)\b/g;
    for (const it of items) {
      const key = (it.title || '').toLowerCase().replace(STOP, '').replace(/[^a-z0-9]+/g, ' ').trim();
      const existing = byKey.get(key);
      if (!existing || (sourceRank[it.source] || 0) > (sourceRank[existing.source] || 0)) {
        byKey.set(key, it);
      }
    }
    return [...byKey.values()];
  };
  const dedupedFindings = dedupBy(findings);
  const dedupedHypotheses = dedupBy(hypotheses);

  // Add business tags to static findings/hypotheses if missing
  const ensureTags = (f) => ({
    customerImpact: f.dimension === 'observability' ? '⚙️ Backend' : '🛒 Customer-visible',
    conversionImpact: f.severity === 'critical' || f.severity === 'high' ? 'high' : f.severity === 'medium' ? 'medium' : 'low',
    effort: 'M',
    ...f,
  });
  const taggedFindings = dedupedFindings.map(ensureTags);

  return {
    findings: taggedFindings,
    hypotheses: dedupedHypotheses,
    quickWins,
    summary: staticAnalysis?.summary || null,
    perfMax,
    aiUsed: aiPresent,
    staticUsed: !!staticAnalysis,
  };
}

function computeVerdict({ pages, pmObs, consoleClusters }) {
  const homepage = pages.find((p) => {
    try { return new URL(p.url).pathname === '/'; } catch { return false; }
  }) || pages[0];

  const failures = [];

  // Failure conditions (from earlier alignment)
  const homeChecks = (homepage?.checklistResults || []);
  const failedHome = homeChecks.filter((c) => c.status === 'fail').length;
  const totalHome = homeChecks.length;
  if (totalHome && failedHome / totalHome > 0.5) {
    failures.push(`Homepage scores below 50% on the conversion benchmark checklist (${failedHome}/${totalHome} failed)`);
  }

  const brokenImages = pages.flatMap((p) => p.findings || []).filter((f) => f.title === 'Broken image').length;
  if (brokenImages >= 1) {
    failures.push(`${brokenImages} broken product/promo image(s) detected`);
  }

  const maxCls = pmObs.perfMax.cls;
  if (maxCls > 0.25) {
    failures.push(`Homepage CLS ${maxCls.toFixed(2)} (severe layout shift; >0.25)`);
  }

  const analyticsBroken = consoleClusters.find((c) => c.profile.title.includes('Analytics blocked'));
  if (analyticsBroken) {
    failures.push('Analytics is broken (CSP blocks GA / Amplitude / similar)');
  }

  const homeTrust = homeChecks.find((c) => c.id === 'home-trust-strip');
  if (homeTrust && homeTrust.status === 'fail') {
    failures.push('No trust signals on homepage');
  }

  if (failures.length === 0) return { state: 'Ready', color: '#27ae60', failures };
  if (failures.length <= 2) return { state: 'Watch', color: '#f39c12', failures };
  return { state: 'Needs Work', color: '#c0392b', failures };
}

async function runAudit(app, settings, runOpts, ai, runDir, opts) {
  const appDir = path.join(runDir, safeFilename(app.name));
  const screenshotDir = path.join(appDir, 'screenshots');
  await fs.mkdir(screenshotDir, { recursive: true });

  const start = Date.now();
  const spinner = ora(`Crawling ${app.name}`).start();

  let pages = [];
  try {
    pages = await crawlApp(app, settings, {
      maxPages: runOpts.maxPages,
      spaWaitMs: settings.spa_wait_ms,
      timeoutMs: settings.timeout_ms,
      mobileOnly: runOpts.mobileOnly,
      desktopOnly: runOpts.desktopOnly,
      screenshotDir,
      onPage: (p) => { spinner.text = `[${app.name}] visiting ${p.url}`; },
      runAuditors: async (pageReport) => {
        spinner.text = `[${app.name}] auditing ${pageReport.url}`;
        await auditPage(pageReport, ai, app.name);
      },
    });
    spinner.succeed(`Crawled ${pages.length} pages of ${app.name}`);
  } catch (err) {
    spinner.fail(`Crawl failed for ${app.name}: ${err.message}`);
  }

  const consoleClusters = dedupeAndCluster(pages).map((c) => ({
    ...c,
    repro: reproductionPacket(c, pages),
  }));

  const useStatic = !ai || opts.useStatic;
  const pmObs = aggregatePmObservations({ pages, appName: app.name, useStatic, aiPresent: !!ai });

  const verdict = computeVerdict({ pages, pmObs, consoleClusters });

  // Translate all raw findings into business language
  const translatedFindingsByPage = pages.map((p) => ({
    ...p,
    translatedFindings: (p.findings || []).map(translateFinding),
  }));

  const durationSec = Math.round((Date.now() - start) / 1000);
  const appReport = {
    app,
    timestamp: new Date().toISOString(),
    durationSec,
    pages: translatedFindingsByPage,
    consoleClusters,
    pmObs,
    verdict,
  };

  const reportSpinner = ora(`Writing reports for ${app.name}`).start();
  try {
    const outDir = path.join(runDir, safeFilename(app.name));
    const reportPath = await generateAppReport(appReport, outDir);
    await generateMarkdownReports(appReport, outDir);

    const jsonOut = path.join(outDir, 'audit.json');
    await fs.writeFile(jsonOut, JSON.stringify({
      ...appReport,
      pages: appReport.pages.map(stripPageReportForJson),
    }, null, 2), 'utf8');

    reportSpinner.succeed(`Reports: ${reportPath}`);
    appReport.reportPath = reportPath;
  } catch (err) {
    reportSpinner.fail(`Report generation failed: ${err.message}`);
    console.error(err);
  }

  return appReport;
}

const program = new Command();
program
  .name('ondc-auditor')
  .description('Self-hosted technical + PM auditor for ONDC Buyer apps. Output is conversion-focused, written for Category Managers and Buyer-App PMs.')
  .version('0.2.0')
  .option('--url <url>', 'Buyer app URL to audit (single-app mode)')
  .option('--name <name>', 'Buyer app name (single-app mode)')
  .option('--seeds <paths>', 'Comma-separated seed paths to crawl', '/')
  .option('--config <path>', 'Path to multi-app config JSON')
  .option('--max-pages <n>', 'Max pages to crawl per app', (v) => parseInt(v, 10), 50)
  .option('--skip-ai', 'Skip Claude PM analysis (technical audits + playbook only)', false)
  .option('--use-static', 'Always include built-in static PM analysis (Hamara Mall, DigiHaat) even when AI is on', false)
  .option('--mobile-only', 'Capture mobile screenshots only', false)
  .option('--desktop-only', 'Capture desktop screenshots only', false)
  .option('--out <dir>', 'Output directory for reports', path.join(ROOT, 'reports'))
  .parse(process.argv);

async function main() {
  const opts = program.opts();
  let config;
  let isMulti = false;

  if (opts.config) {
    config = await loadConfig(path.resolve(opts.config));
    isMulti = config.apps.length > 1;
    if (opts.maxPages && opts.maxPages !== 50) {
      config.settings.max_pages_per_app = opts.maxPages;
    }
  } else if (opts.url && opts.name) {
    config = buildSingleAppConfig(opts);
  } else {
    log.error('Provide either --config <path> OR --url + --name');
    program.outputHelp();
    process.exit(1);
  }

  const skipAi = opts.skipAi || !process.env.ANTHROPIC_API_KEY;
  if (opts.skipAi) {
    log.warn('--skip-ai set; using rule-based PM playbook + static analysis only.');
  } else if (!process.env.ANTHROPIC_API_KEY) {
    log.warn('ANTHROPIC_API_KEY not set; using rule-based PM playbook + static analysis only.');
  }

  let ai = null;
  if (!skipAi) {
    try {
      ai = new PmAnalyzer({
        apiKey: process.env.ANTHROPIC_API_KEY,
        model: config.settings.claude_api?.model,
        maxTokens: config.settings.claude_api?.max_tokens,
        requestsPerMinute: config.settings.claude_api?.requests_per_minute,
      });
      log.info(`AI PM analyzer ready (${config.settings.claude_api?.model})`);
    } catch (err) {
      log.error(`AI analyzer init failed: ${err.message}`);
    }
  }

  const ts = timestamp();
  const runRoot = path.resolve(opts.out);
  const runDir = path.join(runRoot, isMulti ? `${ts}-comparison` : `${ts}-${safeFilename(config.apps[0].name)}`);
  await fs.mkdir(runDir, { recursive: true });

  log.header(`ONDC Buyer App Auditor — ${config.apps.length} app(s)`);
  log.info(`Run directory: ${runDir}`);

  const reports = [];
  const runOpts = {
    maxPages: opts.maxPages,
    mobileOnly: opts.mobileOnly,
    desktopOnly: opts.desktopOnly,
  };

  for (const app of config.apps) {
    log.header(`Auditing: ${app.name}`);
    const r = await runAudit(app, config.settings, runOpts, ai, runDir, opts);
    reports.push(r);
  }

  if (isMulti) {
    const cmpSpinner = ora('Generating comparison report').start();
    try {
      const cmpPath = await generateComparisonReport(reports, runDir);
      cmpSpinner.succeed(`Comparison report: ${cmpPath}`);
    } catch (err) {
      cmpSpinner.fail(`Comparison failed: ${err.message}`);
      console.error(err);
    }
  }

  log.header('Audit complete');
  for (const r of reports) {
    const verdictColor = r.verdict.state === 'Ready' ? chalk.green : r.verdict.state === 'Watch' ? chalk.yellow : chalk.red;
    console.log(`  ${chalk.bold(r.app.name)} — ${verdictColor(r.verdict.state)} · ${r.pages.length} pages · ${r.consoleClusters.length} root-cause clusters · ${r.pmObs.findings.length} PM findings → ${r.reportPath || '(no report)'}`);
  }
}

main().catch((err) => {
  console.error(chalk.red('Fatal error:'), err);
  process.exit(1);
});
