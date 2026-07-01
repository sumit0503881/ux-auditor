import { sameOrigin, normalizeUrl } from '../utils/url-utils.js';

const HEAD_TIMEOUT_MS = 8000;

async function checkUrl(url) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), HEAD_TIMEOUT_MS);
  try {
    let res = await fetch(url, { method: 'HEAD', redirect: 'follow', signal: ac.signal });
    if (res.status === 405 || res.status === 501) {
      res = await fetch(url, { method: 'GET', redirect: 'follow', signal: ac.signal });
    }
    return { ok: res.ok, status: res.status };
  } catch (err) {
    return { ok: false, status: 0, error: err.message };
  } finally {
    clearTimeout(t);
  }
}

export async function auditBrokenLinks(pageReport) {
  const findings = [];
  if (!pageReport.navOk) return findings;
  const page = pageReport.page;
  const baseUrl = pageReport.finalUrl;

  const anchors = await page.$$eval('a[href]', (els) =>
    els.map((a) => ({ href: a.getAttribute('href'), text: (a.innerText || '').trim().slice(0, 80) }))
  ).catch(() => []);

  const images = await page.$$eval('img', (els) =>
    els.map((i) => ({ src: i.currentSrc || i.src, alt: i.alt, naturalWidth: i.naturalWidth, naturalHeight: i.naturalHeight }))
  ).catch(() => []);

  for (const a of anchors) {
    const href = (a.href || '').trim();
    if (!href) {
      findings.push({ category: 'links', severity: 'medium', title: 'Empty href', detail: `Anchor with empty href (text: "${a.text}")` });
      continue;
    }
    if (href === '#') {
      findings.push({ category: 'links', severity: 'low', title: 'Anchor href="#"', detail: `Likely placeholder link (text: "${a.text}")` });
      continue;
    }
    if (href.startsWith('javascript:')) {
      findings.push({ category: 'links', severity: 'medium', title: 'javascript: link', detail: `javascript:void style link (text: "${a.text}")` });
      continue;
    }
  }

  const internalUrls = new Set();
  const externalUrls = new Set();
  for (const a of anchors) {
    const norm = normalizeUrl(a.href, baseUrl);
    if (!norm) continue;
    if (norm.startsWith('http')) {
      if (sameOrigin(norm, baseUrl)) internalUrls.add(norm);
      else externalUrls.add(norm);
    }
  }

  const internalChecks = [...internalUrls].slice(0, 30);
  const externalChecks = [...externalUrls].slice(0, 15);

  const internalResults = await Promise.all(internalChecks.map(async (u) => ({ url: u, ...(await checkUrl(u)) })));
  for (const r of internalResults) {
    if (!r.ok) {
      const sev = r.status >= 500 || r.status === 0 ? 'critical' : r.status === 404 ? 'critical' : 'high';
      findings.push({
        category: 'links',
        severity: sev,
        title: `Broken internal link (${r.status || 'no response'})`,
        detail: r.url + (r.error ? ` — ${r.error}` : ''),
      });
    }
  }

  const externalResults = await Promise.all(externalChecks.map(async (u) => ({ url: u, ...(await checkUrl(u)) })));
  for (const r of externalResults) {
    if (!r.ok) {
      findings.push({
        category: 'links',
        severity: 'medium',
        title: `Broken external link (${r.status || 'no response'})`,
        detail: r.url + (r.error ? ` — ${r.error}` : ''),
      });
    }
  }

  for (const img of images) {
    if (!img.src) continue;
    if (img.naturalWidth === 0 && img.naturalHeight === 0) {
      findings.push({
        category: 'links',
        severity: 'high',
        title: 'Broken image',
        detail: `${img.src} (alt: "${img.alt || ''}")`,
      });
    }
  }

  return findings;
}
