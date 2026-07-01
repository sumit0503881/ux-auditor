// Plain-English explanations for technical terms used in the report.
// Surfaced as inline ? tooltips and in the glossary section.

export const GLOSSARY = {
  'LCP': 'Largest Contentful Paint — the time it takes for the biggest visible thing on the page (usually a hero image or a product card) to appear. Google considers ≤2.5s "good" and ≥4s "poor".',
  'CLS': 'Cumulative Layout Shift — how much the page jumps around as it loads. ≤0.1 is "good"; users mistap things when CLS is high.',
  'FCP': 'First Contentful Paint — the time it takes for the first text or image to appear. Lower is better.',
  'CSP': 'Content Security Policy — a security setting that tells the browser which other websites the page is allowed to talk to. Misconfigured CSPs accidentally block the app\'s own analytics.',
  'CTR': 'Click-Through Rate — out of users who saw something, what % clicked. Standard e-commerce KPI.',
  'a11y': 'Accessibility — design that works for people with disabilities (screen readers, low vision, motor difficulties). Tools like axe-core check WCAG rules automatically.',
  'WCAG': 'Web Content Accessibility Guidelines — the international standard for accessible web content. Most large e-commerce apps target WCAG 2.1 AA.',
  'A/B test': 'Split traffic 50/50 between two versions of a page (Variant A and Variant B), measure which performs better. Standard way to ship UX changes with data confidence.',
  'Conversion rate': 'Out of users who visited, what % completed the goal (placed an order, signed up, etc.).',
  'Funnel': 'The sequence of steps a user takes (e.g., homepage → category → product → cart → checkout). Each step has drop-off you can measure.',
  'Scroll depth': 'How far down a page users scroll. Standard analytics metric for figuring out which content gets seen.',
  'Tap target': 'A button or link size on mobile. Apple and Google both recommend ≥44×44 px to avoid mistapping.',
  'Lazy-load': 'Only fetching images/content when the user scrolls near them. Saves bandwidth and speeds up first paint.',
  'Hero': 'The big banner/image at the top of a page. The most expensive piece of homepage real-estate.',
  'PDP': 'Product Detail Page — the page for a single product.',
  'Listing': 'A page that shows many products (search results, category page).',
  'p75': 'The 75th-percentile measurement — 75% of users had at least this experience. Standard threshold for performance reporting.',
  'RUM': 'Real-User Monitoring — performance metrics collected from actual users on real devices, vs. lab measurements.',
  'CDN': 'Content Delivery Network — servers around the world that serve images and scripts close to the user. Speeds up loading.',
  'SPA': 'Single-Page Application — a web app that renders content with JavaScript instead of fresh HTML per click.',
};

export function tooltipHtml(term) {
  const def = GLOSSARY[term];
  if (!def) return term;
  const escaped = def.replace(/"/g, '&quot;').replace(/</g, '&lt;');
  return `<abbr class="glossary-term" title="${escaped}">${term}</abbr>`;
}

export function glossaryHtml() {
  const entries = Object.entries(GLOSSARY).sort(([a], [b]) => a.localeCompare(b));
  return `<dl class="glossary">
    ${entries.map(([term, def]) => `<dt>${term}</dt><dd>${def.replace(/</g, '&lt;')}</dd>`).join('\n')}
  </dl>`;
}
