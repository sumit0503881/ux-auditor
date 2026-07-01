export const SEVERITY = {
  critical: { rank: 4, color: '#c0392b', label: 'Critical' },
  high: { rank: 3, color: '#e67e22', label: 'High' },
  medium: { rank: 2, color: '#f1c40f', label: 'Medium' },
  low: { rank: 1, color: '#3498db', label: 'Low' },
  info: { rank: 0, color: '#7f8c8d', label: 'Info' },
};

export function bySeverityDesc(a, b) {
  return (SEVERITY[b.severity]?.rank ?? 0) - (SEVERITY[a.severity]?.rank ?? 0);
}

export function severityWeight(sev) {
  const w = { critical: 25, high: 10, medium: 4, low: 1, info: 0 };
  return w[sev] ?? 0;
}

export function computeScore(findings, baseline = 100) {
  const total = findings.reduce((acc, f) => acc + severityWeight(f.severity), 0);
  return Math.max(0, Math.min(100, Math.round(baseline - total)));
}
