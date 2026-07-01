import fs from 'node:fs/promises';
import path from 'node:path';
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

function categoryScore(checklist, category) {
  const items = checklist.filter((c) => c.checkCategory === category && c.status !== 'na');
  if (!items.length) return null;
  const pass = items.filter((c) => c.status === 'pass').length;
  return { pass, total: items.length, pct: Math.round((pass / items.length) * 100) };
}

function pickHomepageScreenshot(app) {
  const homepage = app.pages.find((p) => {
    try { return new URL(p.url).pathname === '/'; } catch { return false; }
  }) || app.pages[0];
  return {
    desktop: homepage?.screenshots?.desktop?.viewport,
    mobile: homepage?.screenshots?.mobile?.viewport,
  };
}

function bestPracticeNarrative(apps) {
  // For each category, identify the highest-scoring app and produce a "X does this well, Y can copy" line
  const lines = [];
  for (const cat of CHECK_CATEGORIES) {
    const ranked = apps.map((a) => ({ a, score: categoryScore(a.allChecklist, cat) })).filter((x) => x.score);
    if (ranked.length < 2) continue;
    ranked.sort((x, y) => y.score.pct - x.score.pct);
    const best = ranked[0];
    const worst = ranked[ranked.length - 1];
    if (best.score.pct === worst.score.pct) continue;
    const passingChecks = best.a.allChecklist.filter((c) => c.checkCategory === cat && c.status === 'pass').slice(0, 3);
    const failingForWorst = worst.a.allChecklist.filter((c) => c.checkCategory === cat && (c.status === 'fail' || c.status === 'partial')).slice(0, 3);
    lines.push({
      category: cat,
      bestName: best.a.name,
      bestScore: best.score,
      worstName: worst.a.name,
      worstScore: worst.score,
      bestPractices: passingChecks.map((c) => c.title),
      worstGaps: failingForWorst.map((c) => `${c.title} — ${c.evidence}`),
    });
  }
  return lines;
}

const CSS = `
* { box-sizing: border-box; }
body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; margin: 0; background: #f5f6f8; color: #1a1a1a; line-height: 1.5; }
header { background: linear-gradient(135deg, #2c3e50, #34495e); color: white; padding: 28px 32px; }
header h1 { margin: 0; }
.container { max-width: 1280px; margin: 0 auto; padding: 24px 32px; }
section { background: white; border-radius: 12px; padding: 22px 26px; margin: 18px 0; box-shadow: 0 2px 6px rgba(0,0,0,0.06); }
section h2 { margin-top: 0; border-bottom: 1px solid #ecf0f1; padding-bottom: 10px; }
table.compare { width: 100%; border-collapse: collapse; margin: 8px 0; }
table.compare th, table.compare td { padding: 10px 12px; text-align: center; border-bottom: 1px solid #ecf0f1; }
table.compare th:first-child, table.compare td:first-child { text-align: left; }
.score-pill { display: inline-block; min-width: 50px; padding: 4px 10px; border-radius: 14px; color: white; font-weight: 600; font-size: 13px; }
.tag.best { display: inline-block; padding: 2px 10px; border-radius: 10px; font-size: 11px; background: #27ae60; color: white; font-weight: 600; }
.tag.worst { display: inline-block; padding: 2px 10px; border-radius: 10px; font-size: 11px; background: #c0392b; color: white; font-weight: 600; }
.muted { color: #7f8c8d; font-size: 12px; }
.shot-row { display: grid; gap: 12px; margin: 12px 0; }
.shot-row img { width: 100%; border: 1px solid #ecf0f1; border-radius: 4px; }
.narrative { border-left: 4px solid #3498db; background: #f1f8ff; padding: 14px 18px; margin: 12px 0; border-radius: 4px; }
.narrative .heading { font-weight: 600; color: #2c3e50; margin-bottom: 6px; }
.narrative ul { margin: 6px 0; padding-left: 22px; font-size: 14px; }
.verdict-badge { display: inline-block; padding: 4px 12px; border-radius: 10px; color: white; font-weight: 600; font-size: 12px; }
.verdict-Ready { background: #27ae60; }
.verdict-Watch { background: #f39c12; }
.verdict-Needs.Work { background: #c0392b; }
@media print { body { background: white; } section { box-shadow: none; border: 1px solid #ecf0f1; } }
`;

function scoreColor(pct) {
  if (pct >= 80) return '#27ae60';
  if (pct >= 50) return '#f39c12';
  return '#c0392b';
}

export async function generateComparisonReport(appReports, outDir) {
  await fs.mkdir(outDir, { recursive: true });

  const apps = appReports.map((r) => {
    const allChecklist = r.pages.flatMap((p) => p.checklistResults || []);
    const passing = allChecklist.filter((c) => c.status === 'pass').length;
    const total = allChecklist.filter((c) => c.status !== 'na').length;
    return {
      name: r.app.name,
      url: r.app.url,
      builtBy: r.app.built_by,
      pages: r.pages,
      verdict: r.verdict,
      consoleClusters: r.consoleClusters,
      allChecklist,
      passing,
      total,
      overallPct: total ? Math.round((passing / total) * 100) : 0,
      pmObs: r.pmObs,
    };
  });

  const screenshots = await Promise.all(apps.map(async (a) => {
    const s = pickHomepageScreenshot(a);
    return {
      name: a.name,
      desktop: await imgToDataUri(s.desktop),
      mobile: await imgToDataUri(s.mobile),
    };
  }));

  const bp = bestPracticeNarrative(apps);

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>ONDC Buyer Apps — Comparison Report</title>
<style>${CSS}</style>
</head>
<body>
<header>
  <div style="max-width:1280px; margin:0 auto;">
    <h1>ONDC Buyer Apps — Comparison</h1>
    <div class="muted" style="color:#ecf0f1; margin-top:4px">${apps.length} apps · ${apps.map((a) => escapeHtml(a.name)).join(' vs ')}</div>
  </div>
</header>
<div class="container">

  <section>
    <h2>At a Glance</h2>
    <table class="compare">
      <thead><tr><th>App</th><th>Verdict</th><th>Conversion checklist</th><th>Pages</th><th>Root-cause clusters</th><th>PM findings</th></tr></thead>
      <tbody>
        ${apps.map((a) => `<tr>
          <td><strong>${escapeHtml(a.name)}</strong><br><span class="muted">${escapeHtml(a.url)}</span></td>
          <td><span class="verdict-badge verdict-${a.verdict.state.replace(/\s/g, '.')}">${escapeHtml(a.verdict.state)}</span></td>
          <td><span class="score-pill" style="background:${scoreColor(a.overallPct)}">${a.passing}/${a.total} (${a.overallPct}%)</span></td>
          <td>${a.pages.length}</td>
          <td>${a.consoleClusters.length}</td>
          <td>${a.pmObs.findings.length}</td>
        </tr>`).join('')}
      </tbody>
    </table>
  </section>

  <section>
    <h2>Per-Category Conversion Benchmark</h2>
    <p class="muted">Each category contains 1-6 binary checks against high-conversion consumer e-commerce patterns.</p>
    <table class="compare">
      <thead>
        <tr>
          <th>Category</th>
          ${apps.map((a) => `<th>${escapeHtml(a.name)}</th>`).join('')}
          <th>Best</th>
        </tr>
      </thead>
      <tbody>
        ${CHECK_CATEGORIES.map((cat) => {
          const scores = apps.map((a) => categoryScore(a.allChecklist, cat));
          const best = scores.reduce((acc, s, i) => (s && (!acc || s.pct > acc.pct) ? { ...s, name: apps[i].name } : acc), null);
          return `<tr>
            <td><strong>${escapeHtml(cat)}</strong></td>
            ${scores.map((s) => `<td>${s ? `<span class="score-pill" style="background:${scoreColor(s.pct)}">${s.pass}/${s.total}</span>` : '<span class="muted">—</span>'}</td>`).join('')}
            <td>${best ? `<span class="tag best">${escapeHtml(best.name)}</span>` : '—'}</td>
          </tr>`;
        }).join('')}
      </tbody>
    </table>
  </section>

  <section>
    <h2>Best-Practice Narrative — what each app can copy from the others</h2>
    ${bp.length === 0 ? '<p class="muted">All apps scored similarly across categories.</p>' : bp.map((b) => `
      <div class="narrative">
        <div class="heading">${escapeHtml(b.category)} — <span class="tag best">${escapeHtml(b.bestName)} ${b.bestScore.pct}%</span> vs <span class="tag worst">${escapeHtml(b.worstName)} ${b.worstScore.pct}%</span></div>
        <div><strong>${escapeHtml(b.bestName)} does this well:</strong>
          <ul>${b.bestPractices.map((p) => `<li>${escapeHtml(p)}</li>`).join('')}</ul>
        </div>
        ${b.worstGaps.length ? `<div><strong>${escapeHtml(b.worstName)} should copy:</strong>
          <ul>${b.worstGaps.map((g) => `<li>${escapeHtml(g)}</li>`).join('')}</ul>
        </div>` : ''}
      </div>
    `).join('')}
  </section>

  <section>
    <h2>Homepage — Side by Side</h2>
    <div class="muted" style="margin-bottom:12px">Desktop above-the-fold view of each app's homepage at audit time.</div>
    <div class="shot-row" style="grid-template-columns: repeat(${apps.length}, 1fr)">
      ${screenshots.map((s) => `<div>
        <div class="muted" style="margin-bottom:6px"><strong>${escapeHtml(s.name)}</strong></div>
        ${s.desktop ? `<img src="${s.desktop}" loading="lazy"/>` : '<div class="muted">No screenshot</div>'}
      </div>`).join('')}
    </div>
    <h3 style="margin-top:24px">Mobile</h3>
    <div class="shot-row" style="grid-template-columns: repeat(${apps.length}, 1fr)">
      ${screenshots.map((s) => `<div>
        ${s.mobile ? `<img src="${s.mobile}" loading="lazy"/>` : '<div class="muted">No screenshot</div>'}
      </div>`).join('')}
    </div>
  </section>

  <footer style="text-align:center; color:#7f8c8d; padding:24px 0; font-size:12px;">
    ondc-buyer-app-auditor · Comparison generated ${new Date().toISOString()}
  </footer>
</div>
</body>
</html>`;

  const out = path.join(outDir, 'report.html');
  await fs.writeFile(out, html, 'utf8');
  return out;
}
