import fs from 'node:fs/promises';
import path from 'node:path';
import { tagColor } from '../translate/business-language.js';
import { glossaryHtml, GLOSSARY } from '../translate/glossary.js';
import { CHECK_CATEGORIES } from '../checks/conversion-checklist.js';

function escapeHtml(s) {
  if (s === null || s === undefined) return '';
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function imgToDataUri(p) {
  if (!p) return '';
  try {
    const buf = await fs.readFile(p);
    return `data:image/png;base64,${buf.toString('base64')}`;
  } catch {
    return '';
  }
}

const VIEWPORTS = { desktop: { w: 1440, h: 900 }, mobile: { w: 375, h: 812 } };

function annotatedScreenshot(uri, bboxes, viewport = 'desktop', label = '') {
  if (!uri) return '';
  const vp = VIEWPORTS[viewport];
  const annos = (bboxes || []).map((b) => {
    const left = (b.x / vp.w) * 100;
    const top = (b.y / vp.h) * 100;
    const w = (b.w / vp.w) * 100;
    const h = (b.h / vp.h) * 100;
    const cls = b.kind === 'positive' ? 'pos' : b.kind === 'warn' ? 'warn' : 'fail';
    return `<div class="anno anno-${cls}" style="left:${left}%; top:${top}%; width:${w}%; height:${h}%;"${b.label ? ` data-label="${escapeHtml(b.label)}"` : ''}></div>`;
  }).join('');
  return `<div class="annotated">
    ${label ? `<div class="shot-label">${escapeHtml(label)}</div>` : ''}
    <div class="annotated-inner"><img src="${uri}" loading="lazy"/>${annos}</div>
  </div>`;
}

// Wrap technical terms in tooltips
function withTooltips(text) {
  if (!text) return '';
  let out = escapeHtml(text);
  for (const term of Object.keys(GLOSSARY).sort((a, b) => b.length - a.length)) {
    const re = new RegExp(`\\b(${term.replace(/\//g, '\\/')})\\b`, 'g');
    out = out.replace(re, (m) => `<abbr class="gloss" title="${GLOSSARY[term].replace(/"/g, '&quot;')}">${m}</abbr>`);
  }
  return out;
}

function tagPill(text, kind) {
  const color = tagColor(text);
  return `<span class="tag-pill" style="background:${color}">${escapeHtml(text)}</span>`;
}

function findingTags(f) {
  return [
    f.customerImpact ? tagPill(f.customerImpact) : '',
    f.conversionImpact ? tagPill(`Conversion: ${f.conversionImpact}`) : '',
    f.effort ? tagPill(`Effort: ${f.effort}`) : '',
  ].filter(Boolean).join(' ');
}

function dataToValidateBlock(d) {
  if (!d) return '';
  return `<div class="dtv">
    <div class="dtv-title">📊 How the Category Manager can validate this with the Buyer-App PM</div>
    <div class="dtv-row"><strong>(a) Data the PM likely already has:</strong> ${withTooltips(d.pmHas || '—')}</div>
    <div class="dtv-row"><strong>(b) What the data will signify:</strong> ${withTooltips(d.signifies || '—')}</div>
    ${(d.askPm && d.askPm.length) ? `<div class="dtv-row"><strong>(c) Questions to ask the Buyer-App PM:</strong>
      <ul class="dtv-q">${d.askPm.map((q) => `<li>${escapeHtml(q)}</li>`).join('')}</ul>
    </div>` : ''}
  </div>`;
}

function pmFindingCard(f) {
  return `<div class="pm-card">
    <div class="pm-head">
      <strong>${escapeHtml(f.title)}</strong>
      <div class="pm-tags">${findingTags(f)}${f.severity ? tagPill(`Severity: ${f.severity}`) : ''}</div>
    </div>
    <div class="pm-body">${withTooltips(f.description || f.plainEnglish || f.detail || '')}</div>
    ${f.recommendation ? `<div class="pm-rec"><strong>Recommendation:</strong> ${withTooltips(f.recommendation)}</div>` : ''}
    ${dataToValidateBlock(f.dataToValidate)}
    ${f.source ? `<div class="pm-src">Source: ${f.source === 'ai' ? 'Claude Vision (AI)' : f.source === 'static' ? 'Curated for this app' : 'Rule-based playbook'}${f.pageUrl ? ` · ${escapeHtml(f.pageUrl)}` : ''}</div>` : ''}
  </div>`;
}

function hypothesisCard(h) {
  const ab = h.ab_test_design || {};
  return `<div class="hypo-card">
    <div class="hypo-head">
      <span class="badge ab">A/B Test</span>
      <strong>${escapeHtml(h.title)}</strong>
      <span class="muted">${escapeHtml(h.dimension || '')}${h.pageUrl ? ` · ${escapeHtml(h.pageUrl)}` : ''}</span>
    </div>
    <div class="hypo-grid">
      <div class="variant variant-a">
        <h5>Variant A — Current</h5>
        <p>${withTooltips(h.current_state || '')}</p>
      </div>
      <div class="variant variant-b">
        <h5>Variant B — Proposed</h5>
        <p>${withTooltips(h.proposed_change || '')}</p>
      </div>
    </div>
    <div class="hypo-meta">
      <div><strong>Metric to measure:</strong> ${withTooltips(h.metric_to_measure || '')}</div>
      ${ab.hypothesis_statement ? `<div><strong>Hypothesis:</strong> ${withTooltips(ab.hypothesis_statement)}</div>` : ''}
      ${ab.sample_size ? `<div><strong>Sample size:</strong> ${escapeHtml(ab.sample_size)}</div>` : ''}
      ${ab.duration ? `<div><strong>Duration:</strong> ${escapeHtml(ab.duration)}</div>` : ''}
      ${ab.success_criteria ? `<div><strong>Success criteria:</strong> ${withTooltips(ab.success_criteria)}</div>` : ''}
    </div>
    ${dataToValidateBlock(h.dataToValidate)}
  </div>`;
}

function checklistRow(c) {
  const statusColor = { pass: '#27ae60', partial: '#f39c12', fail: '#c0392b', na: '#bdc3c7' }[c.status] || '#7f8c8d';
  const statusIcon = { pass: '✓', partial: '◐', fail: '✗', na: '–' }[c.status] || '?';
  return `<tr class="check-row check-${c.status}">
    <td><span class="status-dot" style="background:${statusColor}">${statusIcon}</span></td>
    <td><strong>${escapeHtml(c.title)}</strong>
      <div class="muted check-why">${withTooltips(c.why || '')}</div>
    </td>
    <td class="check-evidence">${withTooltips(c.evidence || '')}</td>
  </tr>`;
}

function checklistByCategory(checklistResults) {
  const byCat = new Map();
  for (const c of checklistResults) {
    if (!byCat.has(c.checkCategory)) byCat.set(c.checkCategory, []);
    byCat.get(c.checkCategory).push(c);
  }
  return [...byCat.entries()];
}

function checklistScoreboard(checklistResults) {
  const summary = checklistByCategory(checklistResults).map(([cat, items]) => {
    const pass = items.filter((i) => i.status === 'pass').length;
    const partial = items.filter((i) => i.status === 'partial').length;
    const fail = items.filter((i) => i.status === 'fail').length;
    const na = items.filter((i) => i.status === 'na').length;
    const total = items.length - na;
    const pct = total ? Math.round((pass / total) * 100) : 0;
    return { cat, pass, partial, fail, na, total, pct };
  });
  return `<div class="scoreboard">
    ${summary.map((s) => `<div class="sb-tile">
      <div class="sb-pct" style="color:${s.pct >= 80 ? '#27ae60' : s.pct >= 50 ? '#f39c12' : '#c0392b'}">${s.pct}%</div>
      <div class="sb-cat">${escapeHtml(s.cat)}</div>
      <div class="sb-bar">
        <span class="bar-pass" style="flex:${s.pass}"></span>
        <span class="bar-partial" style="flex:${s.partial}"></span>
        <span class="bar-fail" style="flex:${s.fail}"></span>
      </div>
      <div class="muted sb-numbers">${s.pass} pass · ${s.partial} partial · ${s.fail} fail${s.na ? ` · ${s.na} n/a` : ''}</div>
    </div>`).join('')}
  </div>`;
}

function reproPacketHtml(packet, screenshotUri) {
  return `<details class="repro">
    <summary>How to reproduce</summary>
    <div class="repro-body">
      <div><strong>URL:</strong> <a href="${escapeHtml(packet.pageUrl)}" target="_blank">${escapeHtml(packet.pageUrl)}</a></div>
      <ol class="repro-steps">${packet.steps.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}</ol>
      <div><strong>Expected error pattern:</strong></div>
      <pre class="repro-error">${escapeHtml(packet.expectedError || '').slice(0, 400)}</pre>
      ${screenshotUri ? `<div class="repro-shot"><img src="${screenshotUri}" loading="lazy"/></div>` : ''}
    </div>
  </details>`;
}

function consoleClustersHtml(clusters, pageScreenshotMap) {
  if (!clusters.length) return '<p class="muted">No console / network root-cause clusters detected.</p>';
  return clusters.map((c) => {
    const p = c.profile;
    const screenshotUri = pageScreenshotMap[c.pages[0]] || '';
    return `<div class="cluster">
      <div class="cluster-head">
        <strong>${escapeHtml(p.title)}</strong>
        <span class="cluster-count">${c.count} occurrence${c.count !== 1 ? 's' : ''} across ${c.pages.length} page${c.pages.length !== 1 ? 's' : ''}</span>
        <div class="pm-tags">${tagPill(p.customerImpact)}${tagPill(`Conversion: ${p.conversionImpact}`)}${tagPill(`Effort: ${p.effort}`)}</div>
      </div>
      <div class="cluster-body">
        <p>${withTooltips(p.plainEnglish)}</p>
        <p><strong>Why this matters:</strong> ${withTooltips(p.why)}</p>
        <p><strong>Recommendation:</strong> ${withTooltips(p.recommendation)}</p>
        ${dataToValidateBlock(p.dataToValidate)}
        ${reproPacketHtml(c.repro, screenshotUri)}
      </div>
    </div>`;
  }).join('');
}

function topN(arr, n) { return arr.slice(0, n); }

function executiveOnePager({ app, verdict, pmObs, pages, hero, checklistResults }) {
  const passing = checklistResults.filter((c) => c.status === 'pass').slice(0, 3);
  const topFindings = topN(pmObs.findings.filter((f) => f.severity === 'critical' || f.severity === 'high'), 3);
  const topHypotheses = topN(pmObs.hypotheses, 3);

  return `<section id="exec" class="report-section">
    <h2>Executive One-Pager</h2>
    <div class="muted" style="margin-bottom:14px">For the Category Manager. Forward this section to the Buyer-App PM for fast context.</div>

    ${pmObs.summary ? `<div class="exec-summary">${withTooltips(pmObs.summary)}</div>` : ''}

    <div class="verdict-card" style="border-left-color:${verdict.color}">
      <div class="verdict-state" style="color:${verdict.color}">${escapeHtml(verdict.state)}</div>
      ${verdict.failures.length ? `<div class="verdict-because">
        <strong>Why:</strong>
        <ul>${verdict.failures.map((f) => `<li>${escapeHtml(f)}</li>`).join('')}</ul>
      </div>` : '<div class="muted">No failure conditions hit. App passes the conversion-benchmark threshold.</div>'}
    </div>

    <div class="exec-grid">
      <div>
        <h3>🚨 Top 3 issues to address</h3>
        ${topFindings.length ? `<ol class="exec-list">${topFindings.map((f) => `<li>
          <strong>${escapeHtml(f.title)}</strong>
          <div class="pm-tags">${findingTags(f)}</div>
          <div class="muted">${withTooltips((f.description || f.plainEnglish || f.detail || '').slice(0, 200))}</div>
        </li>`).join('')}</ol>` : '<p class="muted">No high-severity issues detected.</p>'}
      </div>
      <div>
        <h3>✅ Working well (preserve these)</h3>
        ${passing.length ? `<ul class="exec-list">${passing.map((c) => `<li>
          <strong>${escapeHtml(c.title)}</strong>
          <div class="muted">${withTooltips(c.evidence)}</div>
        </li>`).join('')}</ul>` : '<p class="muted">No passing checks yet.</p>'}
      </div>
      <div>
        <h3>🧪 Top 3 to test next sprint</h3>
        ${topHypotheses.length ? `<ol class="exec-list">${topHypotheses.map((h) => `<li>
          <strong>${escapeHtml(h.title)}</strong>
          <div class="muted">${withTooltips((h.proposed_change || '').slice(0, 160))}</div>
        </li>`).join('')}</ol>` : '<p class="muted">No hypotheses generated.</p>'}
      </div>
    </div>

    ${hero ? `<div class="exec-hero">
      <div class="muted">Homepage at audit time</div>
      ${hero}
    </div>` : ''}

    <div class="forward-hint">
      📤 <strong>Forwarding to a Buyer-App PM?</strong> Open <code>summary.md</code> (CM-friendly paste-into-email) or <code>for-pm.md</code> (PM-friendly per-finding snippets) in this folder.
    </div>
  </section>`;
}

function pmDeepDive({ pmObs, checklistResults }) {
  const findings = pmObs.findings;
  const hypotheses = pmObs.hypotheses;
  const quickWins = pmObs.quickWins;

  return `<section id="pm" class="report-section">
    <h2>PM Deep-Dive</h2>
    <div class="muted" style="margin-bottom:14px">For the Buyer-App PM. Each finding includes plain-English description, recommendation, and the data the Category Manager can request to validate impact.</div>

    <h3>Conversion Benchmark Scoreboard</h3>
    <p class="muted">Each category contains 1-6 binary checks against patterns shared by Amazon, Flipkart, Swiggy, Zomato, Blinkit, Myntra and similar high-conversion consumer apps.</p>
    ${checklistScoreboard(checklistResults)}

    <h3 style="margin-top:24px">Conversion Benchmark Results</h3>
    ${checklistByCategory(checklistResults).map(([cat, items]) => `
      <details class="check-cat" open>
        <summary>${escapeHtml(cat)} <span class="muted">(${items.filter((i)=>i.status==='pass').length}/${items.filter((i)=>i.status!=='na').length})</span></summary>
        <table class="checks">
          <thead><tr><th></th><th>Check</th><th>Evidence</th></tr></thead>
          <tbody>${items.map(checklistRow).join('')}</tbody>
        </table>
      </details>
    `).join('')}

    <h3 style="margin-top:24px">PM Findings ${pmObs.aiUsed ? '<span class="muted">(includes AI vision analysis)</span>' : '<span class="muted">(rule-based playbook + curated)</span>'}</h3>
    ${findings.length ? findings.map(pmFindingCard).join('') : '<p class="muted">No PM findings.</p>'}

    <h3 style="margin-top:24px">Hypotheses for A/B Testing</h3>
    ${hypotheses.length ? hypotheses.map(hypothesisCard).join('') : '<p class="muted">No hypotheses generated.</p>'}

    ${quickWins.length ? `<h3 style="margin-top:24px">Quick Wins</h3>
    <div class="quick-wins"><ul>${quickWins.map((w) => `<li>${withTooltips(typeof w === 'string' ? w : w.text)}</li>`).join('')}</ul></div>` : ''}
  </section>`;
}

function technicalAppendix({ pages, consoleClusters }) {
  // Page-level screenshots map for repro packet
  const screenshotMap = {};
  // Collect all findings for tables, by category
  const allFindings = [];
  for (const p of pages) {
    for (const f of p.translatedFindings || []) allFindings.push({ ...f, pageUrl: p.url });
  }
  const byCat = (c) => allFindings.filter((f) => f.category === c);

  function findingsTable(items) {
    if (!items.length) return '<p class="muted">No issues found.</p>';
    return `<table class="findings">
      <thead><tr><th>Severity</th><th>Issue</th><th>Plain English</th><th>Page</th></tr></thead>
      <tbody>${items.map((f) => `<tr>
        <td>${tagPill(`${f.severity}`)}</td>
        <td><strong>${escapeHtml(f.title)}</strong>
          <div class="pm-tags">${findingTags(f)}</div>
        </td>
        <td>${withTooltips(f.plainEnglish || f.detail || '')}</td>
        <td class="muted">${escapeHtml(f.pageUrl || '')}</td>
      </tr>`).join('')}</tbody>
    </table>`;
  }

  return `<section id="tech" class="report-section">
    <h2>Technical Appendix</h2>
    <div class="muted" style="margin-bottom:14px">For the engineering team. Raw findings, grouped by root cause where possible.</div>

    <h3>Console & Network Errors — Root-Cause Clusters</h3>
    <p class="muted">Raw console errors and failed network requests grouped by signature. Each cluster has a reproduction packet (URL + steps + sample error).</p>
    ${consoleClustersHtml(consoleClusters, screenshotMap)}

    <h3 style="margin-top:24px">Broken Links & Resources</h3>
    ${findingsTable(byCat('links'))}

    <h3 style="margin-top:24px">Accessibility</h3>
    ${findingsTable(byCat('a11y'))}

    <h3 style="margin-top:24px">Performance</h3>
    ${findingsTable(byCat('perf'))}
    <p class="muted">Per-page metrics:</p>
    <table class="findings">
      <thead><tr><th>Page</th><th>LCP</th><th>CLS</th><th>FCP</th><th>Page weight</th><th>Requests</th></tr></thead>
      <tbody>${pages.map((p) => p.perf ? `<tr>
        <td class="muted">${escapeHtml(p.url)}</td>
        <td>${Math.round(p.perf.lcp)} ms</td>
        <td>${(p.perf.cls || 0).toFixed(3)}</td>
        <td>${Math.round(p.perf.fcp)} ms</td>
        <td>${p.perf.transferKB} KB</td>
        <td>${p.perf.resourceCount}</td>
      </tr>` : '').join('')}</tbody>
    </table>

    <h3 style="margin-top:24px">SEO</h3>
    ${findingsTable(byCat('seo'))}
  </section>`;
}

async function pageGallery(pages) {
  const cards = await Promise.all(pages.map(async (p) => {
    const desktopUri = await imgToDataUri(p.screenshots?.desktop?.viewport);
    const mobileUri = await imgToDataUri(p.screenshots?.mobile?.viewport);
    // Collect bboxes from checklist results (positives + warns + fails) and from broken-image findings
    const desktopBboxes = (p.checklistResults || []).flatMap((c) => c.bboxes || []);
    return `<div class="page-card">
      <div class="page-head">
        <h4>${escapeHtml(p.url)}</h4>
        <span class="muted">${p.navOk ? `Nav ${p.navDuration}ms · ${p.translatedFindings?.length || 0} findings` : 'Nav failed'}</span>
      </div>
      <div class="shots">
        ${annotatedScreenshot(desktopUri, desktopBboxes, 'desktop', 'Desktop')}
        ${annotatedScreenshot(mobileUri, [], 'mobile', 'Mobile')}
      </div>
      ${p.perf ? `<div class="page-perf muted">
        ${withTooltips('LCP')} ${Math.round(p.perf.lcp)}ms · ${withTooltips('CLS')} ${(p.perf.cls || 0).toFixed(3)} · ${p.perf.transferKB} KB · ${p.perf.resourceCount} requests
      </div>` : ''}
    </div>`;
  }));
  return `<section id="gallery" class="report-section">
    <h2>Page-by-Page Gallery</h2>
    <div class="muted" style="margin-bottom:14px">Annotated screenshots: <span class="anno-key fail">red box</span> = problem detected · <span class="anno-key warn">orange box</span> = warning · <span class="anno-key pos">green box</span> = good pattern detected.</div>
    ${cards.join('')}
  </section>`;
}

const CSS = `
* { box-sizing: border-box; }
body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 0; color: #1a1a1a; background: #f5f6f8; line-height: 1.5; }
header.report-head { background: linear-gradient(135deg, #2c3e50, #34495e); color: white; padding: 28px 32px; }
header.report-head h1 { margin: 0 0 4px; font-size: 28px; }
header.report-head .meta { opacity: 0.85; font-size: 14px; }
nav.section-tabs { background: white; padding: 12px 32px; border-bottom: 1px solid #ecf0f1; position: sticky; top: 0; z-index: 10; }
nav.section-tabs a { display: inline-block; padding: 6px 14px; margin-right: 6px; border-radius: 16px; text-decoration: none; color: #34495e; font-weight: 500; font-size: 14px; }
nav.section-tabs a:hover { background: #ecf0f1; }
.container { max-width: 1180px; margin: 0 auto; padding: 24px 32px; }
section.report-section { background: white; border-radius: 12px; padding: 24px 28px; margin: 18px 0; box-shadow: 0 2px 6px rgba(0,0,0,0.06); scroll-margin-top: 60px; }
section.report-section h2 { margin-top: 0; border-bottom: 1px solid #ecf0f1; padding-bottom: 10px; font-size: 22px; }
section.report-section h3 { margin-top: 18px; color: #2c3e50; font-size: 16px; }
.muted { color: #7f8c8d; font-size: 12px; }
.exec-summary { background: #f1f8ff; border-left: 4px solid #3498db; padding: 14px 16px; border-radius: 4px; margin: 12px 0; font-size: 15px; }
.verdict-card { border-left: 6px solid #27ae60; padding: 16px 20px; background: #fafbfc; border-radius: 4px; margin: 16px 0; }
.verdict-state { font-size: 24px; font-weight: 700; }
.verdict-because ul { margin: 6px 0 0 18px; padding: 0; }
.exec-grid { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 18px; margin: 18px 0; }
.exec-grid h3 { margin: 0 0 8px; font-size: 14px; }
.exec-list { margin: 0; padding-left: 18px; }
.exec-list li { margin: 8px 0; font-size: 14px; }
.exec-hero { margin: 18px 0; }
.forward-hint { background: #fff8e1; border-left: 4px solid #f39c12; padding: 12px 16px; border-radius: 4px; margin-top: 18px; font-size: 14px; }
.forward-hint code { background: rgba(0,0,0,0.06); padding: 1px 6px; border-radius: 3px; font-size: 12px; }

.tag-pill { display: inline-block; color: white; padding: 2px 9px; border-radius: 10px; font-size: 11px; font-weight: 600; margin-right: 4px; }
.pm-tags { display: inline-flex; flex-wrap: wrap; gap: 4px; align-items: center; margin-top: 4px; }
.badge { color: white; padding: 2px 8px; border-radius: 10px; font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; }
.badge.ab { background: #8e44ad; }

.scoreboard { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 12px; margin: 12px 0; }
.sb-tile { background: #fafbfc; border: 1px solid #ecf0f1; border-radius: 8px; padding: 14px; text-align: center; }
.sb-pct { font-size: 28px; font-weight: 700; }
.sb-cat { font-size: 12px; font-weight: 600; color: #34495e; margin: 2px 0 8px; }
.sb-bar { display: flex; height: 8px; border-radius: 4px; overflow: hidden; background: #ecf0f1; margin: 6px 0; }
.sb-bar > span { display: block; }
.sb-bar .bar-pass { background: #27ae60; }
.sb-bar .bar-partial { background: #f39c12; }
.sb-bar .bar-fail { background: #c0392b; }
.sb-numbers { font-size: 11px; }

details.check-cat { margin: 8px 0; border: 1px solid #ecf0f1; border-radius: 6px; padding: 8px 12px; }
details.check-cat > summary { cursor: pointer; font-weight: 600; padding: 4px; }
table.checks { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 13px; }
table.checks td { padding: 8px; border-bottom: 1px solid #ecf0f1; vertical-align: top; }
.status-dot { display: inline-block; width: 22px; height: 22px; border-radius: 50%; color: white; text-align: center; line-height: 22px; font-weight: 700; font-size: 14px; }
.check-row.check-pass td:first-child { padding-left: 8px; }
.check-why { font-size: 11px; margin-top: 2px; }
.check-evidence { font-size: 12px; color: #555; }

.pm-card { background: #fafbfc; border: 1px solid #ecf0f1; border-left: 4px solid #34495e; border-radius: 6px; padding: 14px 18px; margin: 12px 0; }
.pm-head { display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; align-items: flex-start; }
.pm-body { margin: 8px 0; }
.pm-rec { background: #fff; padding: 8px 10px; border-radius: 4px; margin-top: 8px; font-size: 14px; }
.pm-src { color: #95a5a6; font-size: 11px; margin-top: 8px; }

.dtv { background: #f1f8ff; border-left: 4px solid #3498db; padding: 10px 14px; margin-top: 10px; border-radius: 4px; font-size: 13px; }
.dtv-title { font-weight: 600; color: #2980b9; margin-bottom: 6px; }
.dtv-row { margin: 4px 0; }
.dtv-q { margin: 4px 0 0 18px; padding: 0; }
.dtv-q li { margin: 2px 0; }

.hypo-card { border: 2px solid #8e44ad; border-radius: 8px; padding: 16px; margin: 14px 0; background: #faf6fc; }
.hypo-head { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.hypo-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin: 12px 0; }
.variant { padding: 10px 12px; border-radius: 6px; font-size: 13px; }
.variant-a { background: #ecf0f1; }
.variant-b { background: #d5f5e3; }
.variant h5 { margin: 0 0 6px; font-size: 13px; }
.hypo-meta div { margin: 4px 0; font-size: 13px; }

.quick-wins { background: #e8f8f5; border-left: 4px solid #27ae60; padding: 12px 16px; border-radius: 4px; }
.quick-wins ul { margin: 4px 0; padding-left: 20px; }
.quick-wins li { margin: 4px 0; font-size: 14px; }

.cluster { border: 1px solid #ecf0f1; border-left: 4px solid #c0392b; border-radius: 6px; padding: 14px 18px; margin: 12px 0; background: #fff; }
.cluster-head { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; }
.cluster-count { background: #c0392b; color: white; padding: 2px 8px; border-radius: 10px; font-size: 11px; }
.cluster-body p { margin: 8px 0; font-size: 14px; }
details.repro { background: #fafbfc; border-radius: 4px; padding: 8px 12px; margin-top: 8px; }
details.repro > summary { cursor: pointer; font-weight: 600; font-size: 13px; }
.repro-body { margin-top: 8px; font-size: 13px; }
.repro-steps { margin: 6px 0 6px 18px; }
.repro-error { background: #2c3e50; color: #ecf0f1; padding: 8px 10px; border-radius: 4px; font-size: 11px; max-height: 120px; overflow: auto; white-space: pre-wrap; word-break: break-all; }
.repro-shot img { max-width: 100%; margin-top: 8px; border: 1px solid #ecf0f1; border-radius: 4px; }

table.findings { width: 100%; border-collapse: collapse; font-size: 13px; margin: 8px 0; }
table.findings th, table.findings td { padding: 8px 10px; border-bottom: 1px solid #ecf0f1; text-align: left; vertical-align: top; }
table.findings th { background: #fafbfc; font-size: 11px; text-transform: uppercase; color: #555; }

.page-card { border: 1px solid #ecf0f1; border-radius: 8px; padding: 14px; margin: 14px 0; }
.page-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; margin-bottom: 10px; }
.page-head h4 { margin: 0; font-size: 13px; word-break: break-all; }
.shots { display: grid; grid-template-columns: 2fr 1fr; gap: 12px; }
.shot-label { font-size: 11px; color: #7f8c8d; margin-bottom: 4px; text-transform: uppercase; }
.annotated { position: relative; }
.annotated-inner { position: relative; line-height: 0; }
.annotated img { width: 100%; border: 1px solid #ecf0f1; border-radius: 4px; display: block; }
.anno { position: absolute; pointer-events: none; border-radius: 2px; }
.anno-fail { border: 2px solid #c0392b; background: rgba(192, 57, 43, 0.12); }
.anno-warn { border: 2px solid #f39c12; background: rgba(243, 156, 18, 0.12); }
.anno-pos { border: 2px solid #27ae60; background: rgba(39, 174, 96, 0.10); }
.anno::after {
  content: attr(data-label);
  position: absolute;
  bottom: 100%;
  left: 0;
  background: #2c3e50;
  color: white;
  font-size: 9px;
  padding: 1px 4px;
  border-radius: 2px;
  white-space: nowrap;
  display: none;
}
.anno[data-label]:hover::after { display: block; }
.anno-key { display: inline-block; padding: 1px 6px; border-radius: 3px; font-weight: 600; font-size: 11px; }
.anno-key.fail { background: rgba(192, 57, 43, 0.15); color: #c0392b; }
.anno-key.warn { background: rgba(243, 156, 18, 0.15); color: #b9770e; }
.anno-key.pos { background: rgba(39, 174, 96, 0.15); color: #1e8449; }

abbr.gloss { border-bottom: 1px dotted #7f8c8d; cursor: help; text-decoration: none; }

.glossary { display: grid; grid-template-columns: max-content 1fr; gap: 8px 16px; margin: 12px 0; font-size: 13px; }
.glossary dt { font-weight: 700; color: #2c3e50; }
.glossary dd { margin: 0; }

@media (max-width: 800px) {
  .exec-grid, .hypo-grid, .shots { grid-template-columns: 1fr; }
}
@media print {
  body { background: white; }
  nav.section-tabs { display: none; }
  section.report-section { box-shadow: none; border: 1px solid #ecf0f1; page-break-inside: avoid; }
}
`;

export async function generateAppReport(appReport, outDir) {
  await fs.mkdir(outDir, { recursive: true });

  const { app, verdict, pmObs, pages, consoleClusters } = appReport;
  const allChecklist = pages.flatMap((p) => p.checklistResults || []);
  const homepage = pages.find((p) => { try { return new URL(p.url).pathname === '/'; } catch { return false; } }) || pages[0];

  const heroUri = await imgToDataUri(homepage?.screenshots?.desktop?.viewport);
  const heroBboxes = (homepage?.checklistResults || []).flatMap((c) => c.bboxes || []);
  const hero = heroUri ? annotatedScreenshot(heroUri, heroBboxes, 'desktop', 'Homepage (desktop, above the fold)') : '';

  const galleryHtml = await pageGallery(pages);

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>${escapeHtml(app.name)} — ONDC Buyer App Audit</title>
<style>${CSS}</style>
</head>
<body>
<header class="report-head">
  <div style="max-width:1180px; margin:0 auto;">
    <h1>${escapeHtml(app.name)}</h1>
    <div class="meta">
      <a href="${escapeHtml(app.url)}" style="color:#ecf0f1">${escapeHtml(app.url)}</a>
      ${app.built_by ? ` · Built by ${escapeHtml(app.built_by)}` : ''}
      · Audited ${escapeHtml(appReport.timestamp)}
      · ${pages.length} pages
    </div>
  </div>
</header>
<nav class="section-tabs">
  <a href="#exec">Executive One-Pager</a>
  <a href="#pm">PM Deep-Dive</a>
  <a href="#tech">Technical Appendix</a>
  <a href="#gallery">Page Gallery</a>
  <a href="#glossary">Glossary</a>
</nav>
<div class="container">
  ${executiveOnePager({ app, verdict, pmObs, pages, hero, checklistResults: allChecklist })}
  ${pmDeepDive({ pmObs, checklistResults: allChecklist })}
  ${technicalAppendix({ pages, consoleClusters })}
  ${galleryHtml}
  <section id="glossary" class="report-section">
    <h2>Glossary</h2>
    <p class="muted">Plain-English definitions of every technical term used in this report.</p>
    ${glossaryHtml()}
  </section>
  <footer style="text-align:center; color:#7f8c8d; padding:24px 0; font-size:12px;">
    ondc-buyer-app-auditor v0.2.0 · Audit took ${appReport.durationSec}s · ${pages.length} pages crawled
  </footer>
</div>
</body>
</html>`;

  const out = path.join(outDir, 'report.html');
  await fs.writeFile(out, html, 'utf8');
  return out;
}
