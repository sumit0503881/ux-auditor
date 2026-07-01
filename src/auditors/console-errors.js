export async function auditConsoleErrors(pageReport) {
  const findings = [];

  for (const e of pageReport.pageErrors || []) {
    findings.push({
      category: 'console',
      severity: 'critical',
      title: 'Uncaught JavaScript exception',
      detail: e.message,
      meta: { stack: (e.stack || '').slice(0, 600) },
    });
  }

  for (const c of pageReport.consoleEvents || []) {
    const severity = c.type === 'error' ? 'high' : 'low';
    findings.push({
      category: 'console',
      severity,
      title: c.type === 'error' ? 'Console error' : 'Console warning',
      detail: c.text.slice(0, 400),
      meta: { location: c.location },
    });
  }

  for (const f of pageReport.networkFailures || []) {
    const severity = f.resourceType === 'xhr' || f.resourceType === 'fetch' ? 'high'
      : f.resourceType === 'image' ? 'medium' : 'medium';
    findings.push({
      category: 'console',
      severity,
      title: `Network request failed (${f.resourceType})`,
      detail: `${f.method} ${f.url} — ${f.failure}`,
    });
  }

  return findings;
}
