export function normalizeUrl(rawUrl, base) {
  try {
    const u = new URL(rawUrl, base);
    u.hash = '';
    if (u.pathname.length > 1 && u.pathname.endsWith('/')) {
      u.pathname = u.pathname.replace(/\/+$/, '');
    }
    const params = [...u.searchParams.entries()].sort(([a], [b]) => a.localeCompare(b));
    const sp = new URLSearchParams();
    for (const [k, v] of params) sp.append(k, v);
    u.search = sp.toString() ? `?${sp.toString()}` : '';
    u.hostname = u.hostname.toLowerCase();
    return u.toString();
  } catch {
    return null;
  }
}

export function sameOrigin(targetUrl, originUrl) {
  try {
    const t = new URL(targetUrl);
    const o = new URL(originUrl);
    return t.hostname.replace(/^www\./, '') === o.hostname.replace(/^www\./, '');
  } catch {
    return false;
  }
}

export function safeFilename(s) {
  return s.replace(/[^a-z0-9\-_.]/gi, '_').slice(0, 180);
}

export function urlToSlug(url) {
  try {
    const u = new URL(url);
    const path = (u.pathname + u.search).replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '');
    return safeFilename(path || 'home').slice(0, 80) || 'home';
  } catch {
    return 'page';
  }
}
