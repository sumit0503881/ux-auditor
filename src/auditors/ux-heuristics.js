export async function auditUxHeuristics(pageReport) {
  const findings = [];
  if (!pageReport.navOk) return findings;
  const page = pageReport.page;

  const ux = await page.evaluate(() => {
    const all = (sel) => [...document.querySelectorAll(sel)];
    const visible = (el) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
    };

    const buttons = all('button, [role="button"], a').filter(visible);
    const smallTaps = buttons.filter((b) => {
      const r = b.getBoundingClientRect();
      return (r.width < 44 || r.height < 44) && r.width > 0 && r.height > 0;
    }).length;

    const inputs = all('input[type="search"], input[placeholder*="search" i], [role="search"]');
    const hasSearch = inputs.some(visible);

    const cartIndicators = all('a[href*="cart" i], button[aria-label*="cart" i], [class*="cart" i]').filter(visible).length;

    const formsNoLabels = all('input:not([type="hidden"]):not([type="submit"]):not([type="button"])').filter((i) => {
      const id = i.id;
      const hasLabel = id && document.querySelector(`label[for="${id}"]`);
      const ariaLabel = i.getAttribute('aria-label');
      const placeholder = i.getAttribute('placeholder');
      return !hasLabel && !ariaLabel && !placeholder;
    }).length;

    const lang = document.documentElement.lang || '';
    const bodyText = (document.body?.innerText || '').slice(0, 4000);
    const hasLocationCue = /pincode|pin code|deliver to|delivery at|delivering to|location/i.test(bodyText);

    return { smallTaps, hasSearch, cartIndicators, formsNoLabels, lang, hasLocationCue, totalButtons: buttons.length };
  }).catch(() => null);

  if (!ux) return findings;

  if (ux.smallTaps > 5) {
    findings.push({
      category: 'ux',
      severity: 'medium',
      title: `${ux.smallTaps} small tap targets`,
      detail: 'Tap targets below 44×44px — risky on mobile.',
    });
  }

  if (!ux.hasSearch) {
    findings.push({
      category: 'ux',
      severity: 'medium',
      title: 'No visible search input',
      detail: 'Could not detect a search field — discoverability concern for shoppers.',
    });
  }

  if (ux.cartIndicators === 0) {
    findings.push({
      category: 'ux',
      severity: 'low',
      title: 'No visible cart indicator',
      detail: 'Cart icon/link not detected on this page.',
    });
  }

  if (ux.formsNoLabels > 0) {
    findings.push({
      category: 'ux',
      severity: 'low',
      title: `${ux.formsNoLabels} input(s) without label/placeholder`,
      detail: 'Inputs lacking labels hurt usability and accessibility.',
    });
  }

  if (!ux.lang) {
    findings.push({
      category: 'ux',
      severity: 'low',
      title: 'Missing <html lang> attribute',
      detail: 'Set lang on <html> to help screen readers and translations.',
    });
  }

  if (!ux.hasLocationCue) {
    findings.push({
      category: 'ux',
      severity: 'medium',
      title: 'No visible delivery location cue',
      detail: 'ONDC apps should show a clear "deliver to <pincode>" indicator.',
    });
  }

  return findings;
}
