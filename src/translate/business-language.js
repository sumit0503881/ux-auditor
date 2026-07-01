// Translate technical findings into business-language summaries with tags.

const BIZ_TRANSLATIONS = {
  // a11y
  'Buttons must have discernible text': {
    plainEnglish: 'Some buttons on the page don\'t have a label that screen readers (or any assistive tool) can announce. Visually they may show an icon, but to a screen-reader user they\'re empty.',
    customerImpact: '🛒 Customer-visible',
    conversionImpact: 'low',
    effort: 'S',
    recommendation: 'Add `aria-label` (e.g., `aria-label="Search"`, `aria-label="Add to cart"`) to icon-only buttons, or include visually-hidden text inside.',
    dataToValidate: {
      pmHas: 'Screen-reader user funnel data (rare to track, but Google Analytics with assistive-tech detection works)',
      signifies: 'If accessibility analytics show drop-off on these elements, urgent. Else, lower-priority polish + legal-compliance hygiene.',
      askPm: [
        'Do you track assistive-tech usage / screen-reader sessions?',
        'Is there an accessibility-compliance requirement (WCAG 2.1 AA) for this app?',
      ],
    },
  },
  'Elements must meet minimum color contrast ratio thresholds': {
    plainEnglish: 'Some text on the page has low color contrast against its background — hard to read for low-vision users, and even normal users in bright sunlight.',
    customerImpact: '🛒 Customer-visible',
    conversionImpact: 'medium',
    effort: 'S',
    recommendation: 'Increase contrast to ≥ 4.5:1 for body text and ≥ 3:1 for large text and UI components. Test with Chrome DevTools → Lighthouse.',
    dataToValidate: {
      pmHas: 'Reading time on category/product pages, error-rate on tap targets',
      signifies: 'If users in well-lit conditions tap wrong buttons more often, this could be a contributing factor.',
      askPm: ['What\'s the reading time and error rate on category/product pages?'],
    },
  },
  'Links must have discernible text': {
    plainEnglish: 'Some links don\'t have meaningful text — only images or empty anchors. Hurts SEO, accessibility, and right-click "open in new tab" UX.',
    customerImpact: '🛒 Customer-visible',
    conversionImpact: 'low',
    effort: 'S',
    recommendation: 'Add `aria-label` or visible text to icon-links; ensure linked images have alt text describing the destination.',
    dataToValidate: { pmHas: '—', signifies: 'SEO + a11y polish', askPm: [] },
  },
  'Zooming and scaling must not be disabled': {
    plainEnglish: 'The page disables pinch-to-zoom on mobile, which prevents low-vision users from reading and is a WCAG fail.',
    customerImpact: '🛒 Customer-visible',
    conversionImpact: 'low',
    effort: 'S',
    recommendation: 'Remove `user-scalable=no` and `maximum-scale=1` from the viewport meta tag.',
    dataToValidate: { pmHas: '—', signifies: 'Accessibility/legal polish', askPm: [] },
  },
  '<html> element must have a lang attribute': {
    plainEnglish: 'The page is missing a language declaration on the `<html>` tag. Hurts screen-readers (wrong pronunciation) and search-engine indexing.',
    customerImpact: '⚙️ Backend',
    conversionImpact: 'low',
    effort: 'S',
    recommendation: 'Add `<html lang="en">` (or `lang="hi"` for Hindi pages).',
    dataToValidate: { pmHas: '—', signifies: 'SEO + a11y polish', askPm: [] },
  },

  // perf
  'LCP slow': {
    plainEnglish: 'The biggest piece of content on the page (usually the hero image or a product card) takes longer than 2.5 seconds to appear. Users perceive the page as slow.',
    customerImpact: '🛒 Customer-visible',
    conversionImpact: 'high',
    effort: 'M',
    recommendation: 'Optimize the LCP element: smaller hero image, preload it, reduce render-blocking JS, use a CDN, add `fetchpriority="high"`.',
    dataToValidate: {
      pmHas: 'Real-User-Monitoring (RUM) data: LCP at p50/p75/p95 by device class',
      signifies: 'p75 LCP is the standard; if >2.5s, real users are feeling it.',
      askPm: ['What\'s your p75 LCP across mobile users on 4G in the last 30 days?'],
    },
  },
  'LCP very slow': {
    plainEnglish: 'The biggest piece of content on the page takes more than 4 seconds. Users perceive this as broken; expect 25-40% to abandon.',
    customerImpact: '🛒 Customer-visible',
    conversionImpact: 'high',
    effort: 'M',
    recommendation: 'Same as LCP slow, but with higher urgency. Likely needs hero-image compression, render-path simplification, server-side rendering of above-the-fold content.',
    dataToValidate: {
      pmHas: 'Bounce rate by page-load-time bucket',
      signifies: 'If bounce rate is >40% on slow loads, this is your primary conversion leak.',
      askPm: ['What\'s your bounce rate split by load-time buckets (<2s / 2-4s / >4s)?'],
    },
  },
  'CLS elevated': {
    plainEnglish: 'The page jumps around as it loads — users may tap the wrong thing because content shifts under their finger.',
    customerImpact: '🛒 Customer-visible',
    conversionImpact: 'medium',
    effort: 'M',
    recommendation: 'Reserve space for images and ads (set width+height attributes), avoid inserting content above existing content, preload web fonts.',
    dataToValidate: {
      pmHas: 'Mistap rate or rage-click rate per page',
      signifies: 'If mistap rate is elevated, CLS is contributing.',
      askPm: ['Do you track rage clicks or mistaps? Top pages by mistap rate?'],
    },
  },
  'CLS very high': {
    plainEnglish: 'The page jumps around significantly during load — users will misclick frequently. Direct conversion damage.',
    customerImpact: '🛒 Customer-visible',
    conversionImpact: 'high',
    effort: 'M',
    recommendation: 'Treat as a top-priority bug. Find the offending elements (browser DevTools → Performance → Layout shift) and reserve space for them.',
    dataToValidate: {
      pmHas: 'Rage-click rate, error-rate on form fields',
      signifies: 'High mistap rate strongly correlates with high CLS.',
      askPm: ['Top-3 pages by rage-click rate? Does this match your high-CLS pages?'],
    },
  },

  // seo
  'Missing <title>': {
    plainEnglish: 'The page has no title in the browser tab and no title for search engines.',
    customerImpact: '⚙️ Backend',
    conversionImpact: 'medium',
    effort: 'S',
    recommendation: 'Add a `<title>` tag with 30-60 characters that describes the page. For SPAs, set this dynamically per route.',
    dataToValidate: {
      pmHas: 'Organic search traffic by page type',
      signifies: 'Missing titles tank SEO ranking — affects organic acquisition.',
      askPm: ['What % of acquisition is organic search? Has it dropped recently?'],
    },
  },
  'Missing meta description': {
    plainEnglish: 'No meta description tag — search engines invent their own snippet from page content.',
    customerImpact: '⚙️ Backend',
    conversionImpact: 'low',
    effort: 'S',
    recommendation: 'Add a `<meta name="description" content="...">` of 120-160 chars per route.',
    dataToValidate: { pmHas: 'Search Console CTR by page', signifies: 'Low CTR may correlate with weak descriptions', askPm: ['Search Console: which pages have lowest CTR?'] },
  },
  'No <h1> on page': {
    plainEnglish: 'The page has no main heading. Bad for SEO; bad for screen-reader navigation.',
    customerImpact: '⚙️ Backend',
    conversionImpact: 'low',
    effort: 'S',
    recommendation: 'Add a single `<h1>` per page with the page\'s primary topic.',
    dataToValidate: { pmHas: '—', signifies: 'SEO hygiene', askPm: [] },
  },
};

const FALLBACK_BY_CATEGORY = {
  a11y: { customerImpact: '🛒 Customer-visible', conversionImpact: 'low', effort: 'S' },
  perf: { customerImpact: '🛒 Customer-visible', conversionImpact: 'high', effort: 'M' },
  seo: { customerImpact: '⚙️ Backend', conversionImpact: 'medium', effort: 'S' },
  links: { customerImpact: '🛒 Customer-visible', conversionImpact: 'high', effort: 'S' },
  console: { customerImpact: '⚙️ Backend', conversionImpact: 'medium', effort: 'M' },
  ux: { customerImpact: '🛒 Customer-visible', conversionImpact: 'medium', effort: 'M' },
  conversion: { customerImpact: '🛒 Customer-visible', conversionImpact: 'medium', effort: 'M' },
  pm: { customerImpact: '🛒 Customer-visible', conversionImpact: 'medium', effort: 'M' },
};

export function translateFinding(f) {
  // Try exact title match, then prefix match, then category fallback
  let entry = BIZ_TRANSLATIONS[f.title];
  if (!entry) {
    const key = Object.keys(BIZ_TRANSLATIONS).find((k) => f.title.startsWith(k));
    if (key) entry = BIZ_TRANSLATIONS[key];
  }
  const fallback = FALLBACK_BY_CATEGORY[f.category] || { customerImpact: '⚙️ Backend', conversionImpact: 'low', effort: 'S' };
  return {
    ...f,
    plainEnglish: entry?.plainEnglish || f.detail || '',
    customerImpact: entry?.customerImpact || fallback.customerImpact,
    conversionImpact: entry?.conversionImpact || fallback.conversionImpact,
    effort: entry?.effort || fallback.effort,
    recommendation: entry?.recommendation || f.recommendation || '',
    dataToValidate: entry?.dataToValidate || null,
  };
}

export function tagColor(tag) {
  return {
    '🛒 Customer-visible': '#e74c3c',
    '⚙️ Backend': '#7f8c8d',
    'high': '#c0392b',
    'medium': '#f39c12',
    'low': '#3498db',
    'S': '#27ae60',
    'M': '#f39c12',
    'L': '#c0392b',
  }[tag] || '#7f8c8d';
}
