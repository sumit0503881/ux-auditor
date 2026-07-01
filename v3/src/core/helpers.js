// Small utilities used across auditors.

export function escapeHtml(s) {
  if (s === null || s === undefined) return '';
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function slugify(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

export function safeFilename(s) {
  return String(s).replace(/[^a-z0-9\-_.]/gi, '_').slice(0, 180);
}

export function normalizeUrl(rawUrl, base) {
  try {
    const u = new URL(rawUrl, base);
    u.hash = '';
    if (u.pathname.length > 1 && u.pathname.endsWith('/')) {
      u.pathname = u.pathname.replace(/\/+$/, '');
    }
    return u.toString();
  } catch { return null; }
}

export function sameOrigin(a, b) {
  try {
    return new URL(a).hostname.replace(/^www\./, '') === new URL(b).hostname.replace(/^www\./, '');
  } catch { return false; }
}

export async function fetchHead(url, timeoutMs = 8000) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), timeoutMs);
  try {
    let res = await fetch(url, { method: 'HEAD', redirect: 'follow', signal: ac.signal });
    if (res.status === 405 || res.status === 501) {
      res = await fetch(url, { method: 'GET', redirect: 'follow', signal: ac.signal });
    }
    return { ok: res.ok, status: res.status, finalUrl: res.url };
  } catch (e) {
    return { ok: false, status: 0, error: e.message };
  } finally { clearTimeout(t); }
}

export async function fetchManualRedirect(url, timeoutMs = 8000) {
  // Returns full redirect chain
  const chain = [];
  let current = url;
  for (let i = 0; i < 10; i++) {
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), timeoutMs);
    try {
      const res = await fetch(current, { method: 'GET', redirect: 'manual', signal: ac.signal });
      const status = res.status;
      const location = res.headers.get('location');
      chain.push({ url: current, status, location });
      if (status >= 300 && status < 400 && location) {
        try {
          current = new URL(location, current).toString();
        } catch { break; }
        continue;
      }
      break;
    } catch (e) {
      chain.push({ url: current, status: 0, error: e.message });
      break;
    } finally { clearTimeout(t); }
  }
  return chain;
}

export function severityRank(s) {
  return { critical: 4, high: 3, medium: 2, low: 1 }[s] || 0;
}

export function bySeverityDesc(a, b) { return severityRank(b.severity) - severityRank(a.severity); }
