// HTML report generator — renders any crawl.json into a single self-contained HTML.
// Section 1: All findings (uniform cards, sorted by severity).
// Section 2: Customer journey + per-page deep-dive (preserved from v2).

import fs from 'node:fs/promises';
import path from 'node:path';
import { escapeHtml, bySeverityDesc, severityRank } from '../core/helpers.js';
import { UX_CONTENT, JOURNEY_DIAGNOSIS } from '../ux/content.js';
import { pageTypeKey } from '../ux/page-key.js';

async function imgToDataUri(p) {
  if (!p) return '';
  try {
    const buf = await fs.readFile(p);
    return `data:image/png;base64,${buf.toString('base64')}`;
  } catch { return ''; }
}

function severityBadge(sev) {
  const m = { critical: ['#7c1c14', 'CRITICAL'], high: ['#c0392b', 'HIGH'], medium: ['#e67e22', 'MEDIUM'], low: ['#3498db', 'LOW'] };
  const [bg, lbl] = m[sev] || ['#7f8c8d', 'INFO'];
  return `<span class="badge" style="background:${bg}">${lbl}</span>`;
}

const ISSUE_NUMS = ['❶','❷','❸','❹','❺','❻','❼','❽','❾','❿','⓫','⓬','⓭','⓮','⓯','⓰','⓱','⓲','⓳','⓴'];

// ─── Render one finding card (uniform across all auditors) ───────────────────
async function renderFindingCard(f, idx) {
  const screenshotUri = await imgToDataUri(f.screenshot);
  return `<div class="card">
    <div class="card-head">
      <div class="card-num">#${idx + 1}</div>
      <div class="card-title-area">
        <div class="card-title">${escapeHtml(f.title)}</div>
        <div class="card-tags">${severityBadge(f.severity)} <span class="meta-pill">${escapeHtml(f.kind)}</span></div>
      </div>
    </div>
    <div class="card-body">
      <div class="kv"><div class="k">Page</div><div class="v"><a href="${escapeHtml(f.pageUrl)}" target="_blank">${escapeHtml(f.pageUrl)}</a></div></div>
      <div class="kv"><div class="k">What's broken</div><div class="v">${escapeHtml(f.whatBroken || '')}</div></div>
      <div class="kv"><div class="k">How to verify</div><div class="v verify">${escapeHtml(f.howToVerify || '')}</div></div>
      <div class="kv"><div class="k">Why this matters</div><div class="v">${escapeHtml(f.whyItMatters || '')}</div></div>
      ${screenshotUri ? `<div class="kv"><div class="k">Screenshot</div><div class="v"><img class="shot" src="${screenshotUri}" loading="lazy"/></div></div>` : ''}
      ${f.techDetails ? `<details class="tech">
        <summary>For the buyer-app's tech team</summary>
        <div class="tech-body">
          ${Object.entries(f.techDetails).map(([k, v]) => {
            if (v === null || v === undefined) return '';
            const display = typeof v === 'object' ? JSON.stringify(v, null, 2) : String(v);
            return `<div><strong>${escapeHtml(k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()))}:</strong> <code>${escapeHtml(display).slice(0, 600)}</code></div>`;
          }).join('')}
        </div>
      </details>` : ''}
    </div>
  </div>`;
}

// ─── UX issue card (Section 2) ───────────────────────────────────────────────
function renderUxIssue(issue, idx) {
  return `<div class="ux-issue">
    <div class="ux-num">${ISSUE_NUMS[idx] || '◇'}</div>
    <div class="ux-body">
      <div class="ux-issue-title">${escapeHtml(issue.title)}</div>
      <div class="ux-row"><span class="ux-label">What to improve</span> ${escapeHtml(issue.what)}</div>
      <div class="ux-row"><span class="ux-label">Why it matters</span> ${escapeHtml(issue.why)}</div>
      <div class="standard-callout">
        <div class="standard-head">🏆 What top consumer apps do</div>
        <div class="standard-text">${escapeHtml(issue.standard)}</div>
      </div>
      ${issue.ab ? `<div class="ab-callout">
        <div class="ab-head">🧪 A/B test design</div>
        <div class="ab-grid">
          <div class="ab-cell"><span class="ab-lbl">Variant A · current</span>${escapeHtml(issue.ab.a)}</div>
          <div class="ab-cell"><span class="ab-lbl">Variant B · proposed</span>${escapeHtml(issue.ab.b)}</div>
          <div class="ab-cell"><span class="ab-lbl">Metric</span>${escapeHtml(issue.ab.metric)}</div>
          <div class="ab-cell"><span class="ab-lbl">Expected lift</span>${escapeHtml(issue.ab.expected)}</div>
          <div class="ab-cell ab-cell-wide"><span class="ab-lbl">Sample · duration</span>${escapeHtml(issue.ab.sample)}</div>
        </div>
      </div>` : ''}
    </div>
  </div>`;
}

// ─── Customer journey timeline ──────────────────────────────────────────────
function renderJourney() {
  return `<div class="journey">
    <div class="journey-head">
      <h3>Customer Journey Diagnosis</h3>
      <div class="journey-sub">A real shopper's journey, step by step.</div>
    </div>
    <p class="journey-intro">${escapeHtml(JOURNEY_DIAGNOSIS.intro)}</p>
    <div class="journey-timeline">
      ${JOURNEY_DIAGNOSIS.steps.map((s, i) => `
        <div class="step">
          <div class="step-num">${i + 1}</div>
          <div class="step-content">
            <div class="step-head">${escapeHtml(s.step.replace(/^Step \d+ · /, ''))}</div>
            <div class="step-row"><strong>What happens:</strong> ${escapeHtml(s.whatHappens)}</div>
            <div class="step-row friction"><strong>Friction:</strong> ${escapeHtml(s.friction)}</div>
          </div>
        </div>`).join('')}
    </div>
    <div class="journey-net"><strong>Net effect:</strong> ${escapeHtml(JOURNEY_DIAGNOSIS.netEffect)}</div>
  </div>`;
}

// ─── Per-page UX block ───────────────────────────────────────────────────────
async function renderPageBlock(page) {
  const key = pageTypeKey(page.url);
  if (!key) return '';
  const ux = UX_CONTENT[key];
  if (!ux) return '';
  const desktopUri = await imgToDataUri(page.screenshots?.desktop?.viewport);
  const mobileUri = await imgToDataUri(page.screenshots?.mobile?.viewport);

  return `<div class="page-block">
    <div class="page-head">
      <h3>${escapeHtml(page.label)}</h3>
      <div class="page-url"><a href="${escapeHtml(page.url)}" target="_blank">${escapeHtml(page.url)}</a></div>
    </div>
    ${ux.worksWell?.length ? `<div class="works-well">
      <div class="works-head">✓ What's working — preserve these</div>
      <ul>${ux.worksWell.map((w) => `<li>${escapeHtml(w)}</li>`).join('')}</ul>
    </div>` : ''}
    <div class="screens">
      ${desktopUri ? `<div class="screen"><div class="screen-label">Desktop view</div><img src="${desktopUri}" loading="lazy"/></div>` : ''}
      ${mobileUri ? `<div class="screen screen-mobile"><div class="screen-label">Mobile view</div><img src="${mobileUri}" loading="lazy"/></div>` : ''}
    </div>
    <div class="ux-list">
      ${(ux.desktop || []).map((i, idx) => renderUxIssue(i, idx)).join('')}
    </div>
    ${ux.mobile?.length ? `<div class="mobile-issues">
      <div class="mobile-issues-head">Mobile-specific issues</div>
      ${ux.mobile.map((i, idx) => renderUxIssue(i, idx + (ux.desktop?.length || 0))).join('')}
    </div>` : ''}
  </div>`;
}

// ─── CSS ─────────────────────────────────────────────────────────────────────
const CSS = `
* { box-sizing: border-box; }
body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 0; color: #1a1a1a; background: #f5f6f8; line-height: 1.55; font-size: 15px; }
header.report-head { background: linear-gradient(135deg, #2c3e50 0%, #34495e 100%); color: white; padding: 32px 40px; }
header.report-head h1 { margin: 0 0 6px; font-size: 28px; font-weight: 600; }
header.report-head .meta { opacity: 0.85; font-size: 14px; }
header.report-head .meta a { color: #ecf0f1; }
nav.tabs { background: white; padding: 12px 40px; border-bottom: 1px solid #ecf0f1; position: sticky; top: 0; z-index: 10; box-shadow: 0 1px 2px rgba(0,0,0,0.03); }
nav.tabs a { display: inline-block; padding: 8px 18px; margin-right: 6px; border-radius: 18px; text-decoration: none; color: #34495e; font-weight: 500; font-size: 14px; }
nav.tabs a:hover { background: #ecf0f1; }
.container { max-width: 940px; margin: 0 auto; padding: 24px 40px; }
section.report-section { background: white; border-radius: 12px; padding: 28px 32px; margin: 18px 0; box-shadow: 0 1px 3px rgba(0,0,0,0.05); scroll-margin-top: 64px; }
section.report-section h2 { margin: 0 0 16px; font-size: 22px; font-weight: 600; padding-bottom: 12px; border-bottom: 1px solid #ecf0f1; }
section.report-section h3 { margin: 24px 0 12px; font-size: 16px; font-weight: 600; color: #2c3e50; }
.lead { font-size: 14px; color: #555; line-height: 1.65; margin: 8px 0 18px; }
.muted { color: #7f8c8d; font-size: 13px; }
.summary { background: #fafbfc; border: 1px solid #ecf0f1; border-radius: 8px; padding: 16px 20px; margin: 12px 0; }
.summary-headline { font-size: 16px; margin-bottom: 8px; }
.summary-pills { display: flex; flex-wrap: wrap; gap: 6px; }
.pill { padding: 3px 10px; border-radius: 10px; font-size: 12px; font-weight: 600; color: white; }
.summary-note { font-size: 13px; color: #555; margin-top: 10px; line-height: 1.6; }
.badge { display: inline-block; color: white; padding: 3px 10px; border-radius: 10px; font-size: 11px; font-weight: 700; letter-spacing: 0.04em; }

.card { border: 1px solid #ecf0f1; border-radius: 10px; padding: 20px 22px; margin: 14px 0; background: white; box-shadow: 0 1px 2px rgba(0,0,0,0.03); }
.card-head { display: flex; align-items: flex-start; gap: 14px; margin-bottom: 14px; padding-bottom: 12px; border-bottom: 1px solid #ecf0f1; }
.card-num { font-size: 20px; font-weight: 600; color: #34495e; min-width: 38px; }
.card-title-area { flex: 1; }
.card-title { font-size: 16px; font-weight: 600; color: #1a1a1a; margin-bottom: 6px; }
.card-tags { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
.meta-pill { background: #ecf0f1; color: #34495e; padding: 3px 10px; border-radius: 10px; font-size: 11px; font-weight: 500; font-family: monospace; }
.card-body .kv { display: grid; grid-template-columns: 150px 1fr; gap: 14px; padding: 10px 0; border-bottom: 1px solid #f5f6f8; align-items: flex-start; font-size: 14px; }
.card-body .kv:last-of-type { border-bottom: none; }
.card-body .k { color: #7f8c8d; font-size: 12px; text-transform: uppercase; letter-spacing: 0.04em; font-weight: 600; padding-top: 2px; }
.card-body .v.verify { background: #f0f7ff; border-left: 3px solid #3498db; padding: 8px 12px; border-radius: 4px; }
.card-body img.shot { max-width: 100%; border: 1px solid #ecf0f1; border-radius: 6px; display: block; }
.card-body a { color: #2980b9; word-break: break-all; }
details.tech { margin-top: 12px; background: #fafbfc; padding: 10px 14px; border-radius: 6px; border: 1px dashed #d6dbdf; font-size: 13px; }
details.tech > summary { cursor: pointer; font-weight: 600; color: #555; }
details.tech .tech-body div { margin: 4px 0; }
details.tech code { background: rgba(0,0,0,0.06); padding: 2px 6px; border-radius: 3px; font-size: 12px; word-break: break-all; }

.journey { background: linear-gradient(180deg, #fff8f0 0%, #fffaf3 100%); border: 1px solid #fbe5cc; border-radius: 10px; padding: 22px 26px; margin: 16px 0; }
.journey-head { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; flex-wrap: wrap; }
.journey-head h3 { margin: 0; color: #c45414; font-size: 17px; }
.journey-sub { font-size: 12px; color: #c45414; opacity: 0.7; }
.journey-intro { font-size: 14px; line-height: 1.65; color: #444; margin: 12px 0 16px; }
.journey-timeline { display: flex; flex-direction: column; gap: 10px; }
.step { display: flex; gap: 14px; background: white; border-radius: 8px; padding: 14px 16px; border-left: 3px solid #e67e22; }
.step-num { background: #e67e22; color: white; min-width: 32px; height: 32px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 14px; flex-shrink: 0; }
.step-content { flex: 1; }
.step-head { font-weight: 600; color: #2c3e50; font-size: 15px; margin-bottom: 6px; }
.step-row { font-size: 13px; line-height: 1.6; margin: 4px 0; }
.step-row.friction { background: #fff3e6; padding: 6px 10px; border-radius: 4px; margin-top: 6px; }
.journey-net { background: #34495e; color: #ecf0f1; border-radius: 8px; padding: 14px 18px; margin-top: 14px; font-size: 14px; line-height: 1.6; }

.page-block { border: 1px solid #ecf0f1; border-radius: 10px; padding: 22px 24px; margin: 22px 0; background: white; }
.page-head { padding-bottom: 12px; border-bottom: 1px solid #ecf0f1; margin-bottom: 14px; }
.page-head h3 { margin: 0 0 4px; font-size: 18px; color: #2c3e50; }
.page-url { font-size: 12px; }
.page-url a { color: #2980b9; word-break: break-all; }
.works-well { background: #e8f8f5; border-left: 4px solid #27ae60; padding: 12px 16px; border-radius: 6px; margin: 0 0 14px; }
.works-head { font-weight: 700; color: #1e8449; margin-bottom: 6px; font-size: 14px; }
.works-well ul { margin: 4px 0 0 18px; padding: 0; font-size: 13px; line-height: 1.6; }
.works-well li { margin: 3px 0; }
.screens { display: grid; grid-template-columns: 2.2fr 1fr; gap: 14px; margin: 14px 0; }
.screen-label { font-size: 11px; color: #7f8c8d; text-transform: uppercase; letter-spacing: 0.04em; font-weight: 600; margin-bottom: 6px; }
.screens img { max-width: 100%; border: 1px solid #ecf0f1; border-radius: 6px; display: block; }
.screen-mobile img { max-width: 280px; }
.ux-list { margin: 14px 0; }
.ux-issue { display: flex; gap: 16px; padding: 16px 18px; margin: 12px 0; background: #fafbfc; border-radius: 8px; border-left: 3px solid #34495e; }
.ux-num { font-size: 22px; font-weight: 700; color: #c0392b; min-width: 28px; line-height: 1; padding-top: 2px; flex-shrink: 0; }
.ux-body { flex: 1; min-width: 0; }
.ux-issue-title { font-weight: 700; font-size: 15px; color: #2c3e50; margin-bottom: 10px; }
.ux-row { margin: 8px 0; font-size: 14px; line-height: 1.6; }
.ux-label { color: #7f8c8d; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; font-weight: 600; display: inline-block; min-width: 130px; }
.standard-callout { background: linear-gradient(180deg, #fff9e6 0%, #fffaed 100%); border: 1px solid #f5deb3; border-radius: 6px; padding: 10px 14px; margin: 10px 0; }
.standard-head { font-weight: 700; color: #8b6f00; font-size: 12px; margin-bottom: 4px; text-transform: uppercase; letter-spacing: 0.05em; }
.standard-text { font-size: 13px; line-height: 1.6; color: #5a4a00; }
.ab-callout { background: #faf6fc; border: 1px solid #e6d5ee; border-radius: 6px; padding: 12px 14px; margin: 10px 0; }
.ab-head { font-weight: 700; color: #6c3483; font-size: 12px; margin-bottom: 8px; text-transform: uppercase; letter-spacing: 0.05em; }
.ab-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 14px; font-size: 13px; }
.ab-cell { background: white; padding: 8px 10px; border-radius: 4px; border: 1px solid #efe1f5; }
.ab-cell-wide { grid-column: 1 / -1; }
.ab-lbl { display: block; font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; color: #6c3483; font-weight: 700; margin-bottom: 3px; }
.mobile-issues { margin-top: 14px; padding-top: 14px; border-top: 1px dashed #ecf0f1; }
.mobile-issues-head { font-size: 12px; text-transform: uppercase; letter-spacing: 0.05em; color: #7f8c8d; font-weight: 600; margin-bottom: 8px; }

@media (max-width: 800px) {
  .container { padding: 16px 20px; }
  .card-body .kv { grid-template-columns: 1fr; gap: 4px; }
  .card-body .k { font-size: 11px; }
  .ab-grid { grid-template-columns: 1fr; }
  .screens { grid-template-columns: 1fr; }
  .ux-label { display: block; min-width: 0; margin-bottom: 2px; }
}
@media print {
  body { background: white; font-size: 12px; }
  nav.tabs { display: none; }
  section.report-section { box-shadow: none; border: 1px solid #ecf0f1; page-break-inside: avoid; }
  .card, .page-block, .step { page-break-inside: avoid; }
}
`;

// ─── Main render ─────────────────────────────────────────────────────────────
export async function generate(crawl, outPath) {
  // Aggregate all findings (per-page + site-wide) into one sorted list
  const allFindings = [];
  for (const p of crawl.pages || []) for (const f of (p.findings || [])) allFindings.push(f);
  for (const f of (crawl.siteWideFindings || [])) allFindings.push(f);
  allFindings.sort(bySeverityDesc);

  const sevCount = { critical: 0, high: 0, medium: 0, low: 0 };
  for (const f of allFindings) sevCount[f.severity]++;

  const findingCards = await Promise.all(allFindings.map(renderFindingCard));
  const pageBlocks = await Promise.all((crawl.pages || []).filter((p) => pageTypeKey(p.url)).map(renderPageBlock));

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>${escapeHtml(crawl.app.name)} — Audit Report (v3)</title>
<style>${CSS}</style>
</head>
<body>
<header class="report-head">
  <div style="max-width:940px; margin:0 auto;">
    <h1>${escapeHtml(crawl.app.name)} — Audit Report</h1>
    <div class="meta"><a href="${escapeHtml(crawl.app.url)}">${escapeHtml(crawl.app.url)}</a> · Audited ${escapeHtml(crawl.timestamp.slice(0, 10))} · ${crawl.pages.length} pages${crawl.throttled ? ' · 4G throttled' : ''}</div>
  </div>
</header>
<nav class="tabs">
  <a href="#findings">Section 1 · Findings</a>
  <a href="#ux">Section 2 · UX Improvements</a>
</nav>
<div class="container">
  <section id="findings" class="report-section">
    <h2>Section 1 · Broken &amp; Non-Functional Findings</h2>
    <p class="lead">All findings below are something a customer would experience as broken. Each includes a page URL you can open in your browser to verify in seconds — <strong>no developer tools needed</strong>. The technical detail is collapsed for the engineering team.</p>
    <div class="summary">
      <div class="summary-headline"><strong>${allFindings.length}</strong> finding${allFindings.length !== 1 ? 's' : ''} after strict verification.</div>
      <div class="summary-pills">
        ${sevCount.critical ? `<span class="pill" style="background:#7c1c14">${sevCount.critical} Critical</span>` : ''}
        ${sevCount.high ? `<span class="pill" style="background:#c0392b">${sevCount.high} High</span>` : ''}
        ${sevCount.medium ? `<span class="pill" style="background:#e67e22">${sevCount.medium} Medium</span>` : ''}
        ${sevCount.low ? `<span class="pill" style="background:#3498db">${sevCount.low} Low</span>` : ''}
      </div>
      <div class="summary-note">Auditors run on each page: broken images (HEAD-verified), non-clickable apparent CTAs, redirect chains, mixed-content, structured data, search submission, filter interaction, cart flow, performance${crawl.throttled ? ' (throttled 4G)' : ''}. Site-wide: sitemap/robots, empty-cart UX, 404-page UX.</div>
    </div>
    ${findingCards.length ? findingCards.join('') : '<p class="muted">No issues passed verification.</p>'}
  </section>

  <section id="ux" class="report-section">
    <h2>Section 2 · UX Improvements</h2>
    <p class="lead">A customer-journey narrative, then a per-page deep-dive. Every issue includes <em>what to improve</em>, <em>why it matters</em>, the <em>e-commerce industry standard</em> from comparable consumer apps, and an <em>A/B test design</em> where applicable.</p>
    ${renderJourney()}
    <h3 style="margin-top:32px">Per-page deep-dive</h3>
    ${pageBlocks.join('')}
  </section>

  <footer style="text-align:center; color:#7f8c8d; padding:24px 0; font-size:12px;">
    ondc-buyer-app-auditor v3 · Generated ${new Date().toISOString()}
  </footer>
</div>
</body>
</html>`;

  await fs.writeFile(outPath, html, 'utf8');
  return outPath;
}
