import fs from 'node:fs/promises';
import path from 'node:path';

function findingTagsLine(f) {
  const parts = [];
  if (f.customerImpact) parts.push(f.customerImpact);
  if (f.conversionImpact) parts.push(`Conversion: ${f.conversionImpact}`);
  if (f.effort) parts.push(`Effort: ${f.effort}`);
  return parts.join(' · ');
}

function dataToValidateMd(d, indent = '') {
  if (!d) return '';
  const I = indent;
  const lines = [
    `${I}**📊 How to validate this with the Buyer-App PM**`,
    `${I}- *Data the PM likely already has:* ${d.pmHas || '—'}`,
    `${I}- *What the data will signify:* ${d.signifies || '—'}`,
  ];
  if (d.askPm && d.askPm.length) {
    lines.push(`${I}- *Questions to ask the PM:*`);
    for (const q of d.askPm) lines.push(`${I}    - ${q}`);
  }
  return lines.join('\n');
}

function summaryMd(appReport) {
  const { app, verdict, pmObs, pages, consoleClusters } = appReport;
  const top3 = pmObs.findings.filter((f) => f.severity === 'critical' || f.severity === 'high').slice(0, 3);
  const topHypos = pmObs.hypotheses.slice(0, 3);
  const allChecklist = pages.flatMap((p) => p.checklistResults || []);
  const passing = allChecklist.filter((c) => c.status === 'pass');
  const passingTotal = allChecklist.filter((c) => c.status !== 'na').length;

  return `# ${app.name} — ONDC Buyer App Audit Summary

**URL:** ${app.url}
**Audited:** ${appReport.timestamp}
**Pages crawled:** ${pages.length}

---

## Verdict: ${verdict.state}

${verdict.failures.length ? `**Why:**\n${verdict.failures.map((f) => `- ${f}`).join('\n')}` : 'No failure conditions hit.'}

---

## Conversion Benchmark Score

**${passing.length} / ${passingTotal}** checks passing against high-conversion consumer e-commerce patterns (Amazon, Flipkart, Swiggy, Zomato, Blinkit, Myntra benchmarks).

---

${pmObs.summary ? `## Headline\n\n${pmObs.summary}\n\n---\n\n` : ''}## 🚨 Top 3 issues to address

${top3.length === 0 ? '_No high-severity issues._' : top3.map((f, i) => `**${i + 1}. ${f.title}**
${findingTagsLine(f)}

${f.description || f.plainEnglish || f.detail || ''}

*Recommendation:* ${f.recommendation || ''}
`).join('\n---\n\n')}

---

## 🧪 Top 3 hypotheses to test next sprint

${topHypos.length === 0 ? '_No hypotheses generated._' : topHypos.map((h, i) => `**${i + 1}. ${h.title}**

- *Variant A (current):* ${h.current_state || ''}
- *Variant B (proposed):* ${h.proposed_change || ''}
- *Metric:* ${h.metric_to_measure || ''}
- *Sample / duration:* ${(h.ab_test_design && h.ab_test_design.sample_size) || ''} · ${(h.ab_test_design && h.ab_test_design.duration) || ''}
`).join('\n---\n\n')}

---

## ⚙️ Backend / Tech notes

- ${consoleClusters.length} root-cause clusters detected from ${pages.reduce((a, p) => a + (p.consoleEvents?.length || 0) + (p.networkFailures?.length || 0), 0)} raw console/network events.
- Top issue: ${consoleClusters[0]?.profile?.title || 'none'}

---

_Forward this summary to the Buyer-App PM. The full report is at \`report.html\` in the same folder; per-finding "send to PM" snippets are at \`for-pm.md\`._
`;
}

function forPmMd(appReport) {
  const { app, pmObs, consoleClusters } = appReport;
  const out = [];
  out.push(`# ${app.name} — Findings for the Buyer-App PM\n`);
  out.push(`Each section below is copy-paste-ready. Send one issue at a time, or all at once.\n`);
  out.push(`---\n`);

  for (const f of pmObs.findings) {
    out.push(`## ${f.title}\n`);
    out.push(`**Tags:** ${findingTagsLine(f)} · Severity: ${f.severity || 'medium'}\n`);
    out.push(`**Issue:** ${f.description || f.plainEnglish || f.detail || ''}\n`);
    if (f.recommendation) out.push(`**Recommendation:** ${f.recommendation}\n`);
    if (f.dataToValidate) out.push(dataToValidateMd(f.dataToValidate));
    out.push(`\n---\n`);
  }

  if (pmObs.hypotheses.length) {
    out.push(`# Hypotheses for A/B Testing\n`);
    for (const h of pmObs.hypotheses) {
      out.push(`## ${h.title}\n`);
      out.push(`- **Variant A (current):** ${h.current_state || ''}`);
      out.push(`- **Variant B (proposed):** ${h.proposed_change || ''}`);
      out.push(`- **Metric to measure:** ${h.metric_to_measure || ''}`);
      const ab = h.ab_test_design || {};
      if (ab.hypothesis_statement) out.push(`- **Hypothesis:** ${ab.hypothesis_statement}`);
      if (ab.sample_size) out.push(`- **Sample size:** ${ab.sample_size}`);
      if (ab.duration) out.push(`- **Duration:** ${ab.duration}`);
      if (ab.success_criteria) out.push(`- **Success criteria:** ${ab.success_criteria}`);
      if (h.dataToValidate) {
        out.push('');
        out.push(dataToValidateMd(h.dataToValidate));
      }
      out.push(`\n---\n`);
    }
  }

  if (consoleClusters.length) {
    out.push(`# Engineering / Backend\n`);
    out.push(`The following root-cause clusters need engineering attention. Each has a reproduction packet (URL + steps + sample error).\n`);
    for (const c of consoleClusters) {
      out.push(`## ${c.profile.title} (${c.count} occurrence${c.count !== 1 ? 's' : ''})\n`);
      out.push(`${c.profile.plainEnglish}\n`);
      out.push(`**Why this matters:** ${c.profile.why}\n`);
      out.push(`**Recommendation:** ${c.profile.recommendation}\n`);
      out.push(`**Reproduce:**`);
      out.push(`- URL: ${c.repro.pageUrl}`);
      for (const s of c.repro.steps) out.push(`- ${s}`);
      out.push(`- Expected error: \`${(c.repro.expectedError || '').slice(0, 200)}\``);
      out.push(`\n---\n`);
    }
  }

  return out.join('\n');
}

export async function generateMarkdownReports(appReport, outDir) {
  await fs.mkdir(outDir, { recursive: true });
  const summaryPath = path.join(outDir, 'summary.md');
  const forPmPath = path.join(outDir, 'for-pm.md');
  await fs.writeFile(summaryPath, summaryMd(appReport), 'utf8');
  await fs.writeFile(forPmPath, forPmMd(appReport), 'utf8');
  return { summaryPath, forPmPath };
}
