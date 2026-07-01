import { AxeBuilder } from '@axe-core/playwright';

const IMPACT_TO_SEVERITY = {
  critical: 'high',
  serious: 'high',
  moderate: 'medium',
  minor: 'low',
};

export async function auditAccessibility(pageReport) {
  const findings = [];
  if (!pageReport.navOk) return findings;
  try {
    const result = await new AxeBuilder({ page: pageReport.page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();

    for (const v of result.violations) {
      const severity = IMPACT_TO_SEVERITY[v.impact] || 'low';
      findings.push({
        category: 'a11y',
        severity,
        title: v.help,
        detail: v.description,
        meta: {
          ruleId: v.id,
          impact: v.impact,
          helpUrl: v.helpUrl,
          nodes: (v.nodes || []).slice(0, 3).map((n) => ({
            target: (n.target || []).join(' '),
            html: (n.html || '').slice(0, 200),
            failureSummary: (n.failureSummary || '').slice(0, 200),
          })),
          totalNodes: v.nodes?.length || 0,
        },
      });
    }
  } catch (err) {
    findings.push({
      category: 'a11y',
      severity: 'info',
      title: 'axe-core failed to run',
      detail: err.message,
    });
  }
  return findings;
}
