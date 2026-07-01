export async function auditPerformance(pageReport) {
  const findings = [];
  const perf = pageReport.perf;
  if (!perf) return findings;

  if (perf.lcp > 4000) {
    findings.push({ category: 'perf', severity: 'critical', title: `LCP very slow (${Math.round(perf.lcp)} ms)`, detail: 'Largest Contentful Paint exceeds 4s — users perceive the page as broken.' });
  } else if (perf.lcp > 2500) {
    findings.push({ category: 'perf', severity: 'high', title: `LCP slow (${Math.round(perf.lcp)} ms)`, detail: 'Largest Contentful Paint exceeds 2.5s.' });
  }

  if (perf.cls > 0.25) {
    findings.push({ category: 'perf', severity: 'high', title: `CLS very high (${perf.cls.toFixed(3)})`, detail: 'Severe layout shift — content jumps as page loads.' });
  } else if (perf.cls > 0.1) {
    findings.push({ category: 'perf', severity: 'medium', title: `CLS elevated (${perf.cls.toFixed(3)})`, detail: 'Visible layout shifts during load.' });
  }

  if (perf.transferKB > 5120) {
    findings.push({ category: 'perf', severity: 'medium', title: `Page weight ${(perf.transferKB / 1024).toFixed(1)} MB`, detail: 'Page transfer size exceeds 5MB — costly on Indian mobile data plans.' });
  }

  if (perf.resourceCount > 200) {
    findings.push({ category: 'perf', severity: 'low', title: `${perf.resourceCount} HTTP requests`, detail: 'Large number of network requests can hurt performance.' });
  }

  if (perf.fcp > 3000) {
    findings.push({ category: 'perf', severity: 'medium', title: `FCP slow (${Math.round(perf.fcp)} ms)`, detail: 'First Contentful Paint exceeds 3s.' });
  }

  return findings;
}
