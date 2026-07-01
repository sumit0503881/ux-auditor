export async function auditSeo(pageReport) {
  const findings = [];
  if (!pageReport.navOk) return findings;
  const page = pageReport.page;

  const meta = await page.evaluate(() => {
    const get = (sel) => document.querySelector(sel);
    const all = (sel) => [...document.querySelectorAll(sel)];
    return {
      title: document.title || '',
      description: get('meta[name="description"]')?.getAttribute('content') || '',
      viewport: get('meta[name="viewport"]')?.getAttribute('content') || '',
      canonical: get('link[rel="canonical"]')?.getAttribute('href') || '',
      ogTitle: get('meta[property="og:title"]')?.getAttribute('content') || '',
      ogDesc: get('meta[property="og:description"]')?.getAttribute('content') || '',
      ogImage: get('meta[property="og:image"]')?.getAttribute('content') || '',
      h1Count: all('h1').length,
      h1Texts: all('h1').slice(0, 3).map((h) => (h.innerText || '').trim().slice(0, 80)),
      imgs: all('img').map((i) => ({ src: i.currentSrc || i.src, alt: i.alt })),
    };
  }).catch(() => null);

  if (!meta) return findings;

  if (!meta.title) {
    findings.push({ category: 'seo', severity: 'high', title: 'Missing <title>', detail: 'Page has no title tag.' });
  } else if (meta.title.length < 30 || meta.title.length > 60) {
    findings.push({ category: 'seo', severity: 'low', title: `Title length suboptimal (${meta.title.length} chars)`, detail: `"${meta.title}" — recommend 30-60 chars.` });
  }

  if (!meta.description) {
    findings.push({ category: 'seo', severity: 'medium', title: 'Missing meta description', detail: 'No <meta name="description"> tag found.' });
  } else if (meta.description.length < 120 || meta.description.length > 160) {
    findings.push({ category: 'seo', severity: 'low', title: `Description length suboptimal (${meta.description.length} chars)`, detail: 'Recommend 120-160 chars.' });
  }

  if (!meta.viewport) {
    findings.push({ category: 'seo', severity: 'high', title: 'Missing viewport meta', detail: 'Mobile rendering will be broken without <meta name="viewport">.' });
  }

  if (meta.h1Count === 0) {
    findings.push({ category: 'seo', severity: 'medium', title: 'No <h1> on page', detail: 'Pages should have at least one h1.' });
  } else if (meta.h1Count > 1) {
    findings.push({ category: 'seo', severity: 'low', title: `Multiple <h1> tags (${meta.h1Count})`, detail: `Texts: ${meta.h1Texts.join(' | ')}` });
  }

  if (!meta.canonical) {
    findings.push({ category: 'seo', severity: 'low', title: 'Missing canonical URL', detail: 'No <link rel="canonical"> tag.' });
  }

  const ogMissing = [];
  if (!meta.ogTitle) ogMissing.push('og:title');
  if (!meta.ogDesc) ogMissing.push('og:description');
  if (!meta.ogImage) ogMissing.push('og:image');
  if (ogMissing.length) {
    findings.push({ category: 'seo', severity: 'low', title: 'Missing Open Graph tags', detail: `Missing: ${ogMissing.join(', ')}` });
  }

  const imgsNoAlt = meta.imgs.filter((i) => i.src && !i.alt);
  if (imgsNoAlt.length > 0) {
    findings.push({
      category: 'seo',
      severity: 'medium',
      title: `${imgsNoAlt.length} image(s) without alt text`,
      detail: imgsNoAlt.slice(0, 5).map((i) => i.src).join(', '),
    });
  }

  return findings;
}
