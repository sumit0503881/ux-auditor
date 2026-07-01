// Group raw console / network events into root-cause clusters.
// Output: array of grouped findings with a count, one example, and a clear root cause.

function hostOf(url) {
  try { return new URL(url).host; } catch { return url; }
}

function classifyConsoleEvent(c) {
  const t = c.text || '';
  if (/Content Security Policy/i.test(t)) {
    const m = t.match(/Connecting to '([^']+)'|load (https?:\/\/[^\s\.]+\.[^\s'"]+)/);
    const target = m ? (m[1] || m[2]) : '';
    return { kind: 'csp_violation', target: target ? hostOf(target) : 'unknown', raw: t };
  }
  if (/Failed to load resource/i.test(t)) return { kind: 'resource_load_fail', raw: t };
  if (/Refused to/i.test(t)) return { kind: 'refused', raw: t };
  if (/cookie/i.test(t) && /reject|invalid/i.test(t)) return { kind: 'cookie_warning', raw: t };
  if (/deprecated/i.test(t)) return { kind: 'deprecated_api', raw: t };
  if (/CORS/i.test(t)) return { kind: 'cors', raw: t };
  return { kind: 'other_console', raw: t };
}

function classifyNetworkFailure(f) {
  const url = f.url || '';
  const host = hostOf(url);
  const isAnalytics = /google-analytics|googletagmanager|amplitude|segment|mixpanel|hotjar|clarity|cloudflareinsights|conversionsapigateway|mpc-prod/i.test(url);
  if (isAnalytics) return { kind: 'analytics_failure', host, resourceType: f.resourceType };
  if (f.resourceType === 'image') return { kind: 'image_failure', host, resourceType: f.resourceType };
  if (f.resourceType === 'script') return { kind: 'script_failure', host, resourceType: f.resourceType };
  if (f.resourceType === 'xhr' || f.resourceType === 'fetch') return { kind: 'api_failure', host, resourceType: f.resourceType };
  return { kind: 'other_network', host, resourceType: f.resourceType };
}

const ROOT_CAUSE_PROFILES = {
  csp_analytics: {
    title: 'Analytics blocked by Content Security Policy',
    plainEnglish: 'The buyer app\'s own Content Security Policy is blocking its analytics endpoints (Google Analytics, Amplitude, etc.). Every page view, the browser refuses to send the data.',
    customerImpact: '⚙️ Backend',
    conversionImpact: 'high',
    effort: 'S',
    why: 'Without working analytics, the buyer-app PM cannot see what users do, where they drop off, or which products are viewed. Optimization is impossible without data.',
    recommendation: 'Update the Content-Security-Policy `connect-src` directive to allow the analytics domains the app uses (e.g., `*.google-analytics.com`, `*.amplitude.com`, `*.cloudflareinsights.com`). Verify in DevTools → Console that no CSP violations remain on a fresh load.',
    dataToValidate: {
      pmHas: 'GA / Amplitude (or whatever analytics tool is wired up) event volume per day',
      signifies: 'If event volume is unexpectedly low or zero, this finding is critical. If volume looks healthy, the CSP only blocks a subset and impact is partial.',
      askPm: [
        'What are your daily / weekly active users in GA or Amplitude?',
        'Does this match the Buyer-App\'s server-side login or order count? (Big gap → analytics broken.)',
        'Which analytics tools are wired up: GA4, Amplitude, Mixpanel, Segment, custom?',
      ],
    },
  },
  csp_third_party: {
    title: 'Third-party services blocked by CSP',
    plainEnglish: 'The app\'s Content Security Policy blocks third-party services (chat widgets, marketing pixels, etc.).',
    customerImpact: '⚙️ Backend',
    conversionImpact: 'medium',
    effort: 'S',
    why: 'May silently disable features the marketing or growth team is paying for.',
    recommendation: 'Audit the CSP `connect-src` and `script-src` against the list of third-party tools the app intends to use. Either whitelist them or remove the unused tools.',
    dataToValidate: {
      pmHas: 'List of third-party tools currently in use (marketing pixels, chat, A/B testing, etc.)',
      signifies: 'If a tool the team thinks is running shows zero data, the CSP is silently disabling it.',
      askPm: ['Which third-party scripts/tools does the app use? Are any of their dashboards showing unexpected zero-data?'],
    },
  },
  product_image_failures: {
    title: 'Product / promo images failing to load',
    plainEnglish: 'Some product or promotional images return network errors and never appear to the user — the placeholder shows instead.',
    customerImpact: '🛒 Customer-visible',
    conversionImpact: 'high',
    effort: 'S',
    why: 'Broken product images are one of the most damaging UX defects. Users skip products they can\'t see.',
    recommendation: 'Identify which CDN(s) are returning 4xx/5xx (sample URLs in the appendix). Verify product-data quality: stale catalog entries pointing to deleted images, expired image hosts, missing fallback. Add server-side image-validity checks to the catalog ingestion pipeline.',
    dataToValidate: {
      pmHas: 'Image-load failure rate from frontend monitoring (Sentry, custom logging) and product-impressions-vs-clicks data',
      signifies: 'If failure rate > 0.5%, real customers are seeing broken images at scale. If product-impression CTR is unusually low for affected SKUs, image issues correlate.',
      askPm: [
        'Do you track frontend image-load failures? What\'s the daily failure rate by CDN?',
        'For products listed in the appendix, can you confirm catalog-data quality?',
        'What\'s your product-impression CTR vs. industry benchmark?',
      ],
    },
  },
  api_failures: {
    title: 'Backend API requests failing',
    plainEnglish: 'XHR/fetch requests to the buyer app\'s own APIs are failing — some core functionality may be unavailable to the user.',
    customerImpact: '🛒 Customer-visible',
    conversionImpact: 'high',
    effort: 'M',
    why: 'API failures can break product loading, search, cart, or checkout — direct conversion damage.',
    recommendation: 'Triage failing endpoints by impact (cart > search > recommendations). Check error rates in backend logs; correlate with deployment timing.',
    dataToValidate: {
      pmHas: 'Backend error rate metrics (5xx, 4xx) by endpoint',
      signifies: 'If error rate is elevated on cart/checkout endpoints, this finding is severe.',
      askPm: [
        'What\'s the current error rate on the core endpoints (search, cart, checkout)?',
        'Have there been recent deployments that correlate with the errors?',
      ],
    },
  },
  uncaught_js: {
    title: 'Uncaught JavaScript exceptions',
    plainEnglish: 'JavaScript code on the page is throwing errors that aren\'t handled. The page may continue to function, but features are likely silently broken for some users.',
    customerImpact: '🛒 Customer-visible',
    conversionImpact: 'high',
    effort: 'M',
    why: 'Uncaught exceptions on production = bugs the team didn\'t catch in QA. Real users are hitting these right now.',
    recommendation: 'Wire up a JS error monitoring tool (Sentry, BugSnag, or similar) to capture these in production. Triage by frequency and user-impact.',
    dataToValidate: {
      pmHas: 'Sentry / BugSnag dashboard with daily error counts',
      signifies: 'Errors that fire on every page load are top-priority. Sporadic errors with low user count are lower.',
      askPm: ['Do you have a JS error monitoring tool? Top 5 errors by user count last week?'],
    },
  },
  generic_console: {
    title: 'Console warnings & deprecation notices',
    plainEnglish: 'Various browser console warnings — usually deprecated APIs, cookie issues, or library debug messages. Often noise but can hide real signals.',
    customerImpact: '⚙️ Backend',
    conversionImpact: 'low',
    effort: 'S',
    why: 'Most are harmless, but a noisy console makes it harder for the team to spot real bugs during development.',
    recommendation: 'Triage and silence the harmless ones; investigate the rest case-by-case.',
    dataToValidate: { pmHas: 'Internal dev-team awareness', signifies: 'Mostly diagnostic', askPm: [] },
  },
};

function pickProfile(group) {
  const k = group.kind;
  if (k === 'csp_violation') {
    if (/google-analytics|amplitude|segment|mixpanel|hotjar|cloudflareinsights|conversionsapigateway|mpc-prod|google\.com\/g\/collect/i.test(group.signature)) {
      return ROOT_CAUSE_PROFILES.csp_analytics;
    }
    return ROOT_CAUSE_PROFILES.csp_third_party;
  }
  if (k === 'analytics_failure') return ROOT_CAUSE_PROFILES.csp_analytics;
  if (k === 'image_failure') return ROOT_CAUSE_PROFILES.product_image_failures;
  if (k === 'api_failure') return ROOT_CAUSE_PROFILES.api_failures;
  if (k === 'pageerror') return ROOT_CAUSE_PROFILES.uncaught_js;
  return ROOT_CAUSE_PROFILES.generic_console;
}

export function dedupeAndCluster(pageReports) {
  // Aggregate ALL events across pages into root-cause groups.
  const groups = new Map();

  function addToGroup(key, kind, signature, sample, pageUrl) {
    if (!groups.has(key)) {
      groups.set(key, {
        kind,
        signature,
        count: 0,
        examples: [],
        pages: new Set(),
      });
    }
    const g = groups.get(key);
    g.count++;
    g.pages.add(pageUrl);
    if (g.examples.length < 3) g.examples.push(sample);
  }

  for (const p of pageReports) {
    for (const c of (p.consoleEvents || [])) {
      const cls = classifyConsoleEvent(c);
      const key = `${cls.kind}|${cls.target || cls.kind}`;
      addToGroup(key, cls.kind, cls.target || cls.kind, c.text.slice(0, 240), p.url);
    }
    for (const e of (p.pageErrors || [])) {
      const sig = (e.message || '').split('\n')[0].slice(0, 120);
      const key = `pageerror|${sig}`;
      addToGroup(key, 'pageerror', sig, e.message, p.url);
    }
    for (const f of (p.networkFailures || [])) {
      const cls = classifyNetworkFailure(f);
      const key = `${cls.kind}|${cls.host}`;
      addToGroup(key, cls.kind, cls.host, `${f.method} ${f.url} — ${f.failure}`, p.url);
    }
  }

  const clusters = [];
  for (const [key, g] of groups) {
    const profile = pickProfile(g);
    clusters.push({
      key,
      kind: g.kind,
      signature: g.signature,
      count: g.count,
      pages: [...g.pages],
      examples: g.examples,
      profile,
    });
  }

  clusters.sort((a, b) => {
    const order = { high: 3, medium: 2, low: 1 };
    return (order[b.profile.conversionImpact] - order[a.profile.conversionImpact]) || (b.count - a.count);
  });
  return clusters;
}

export function reproductionPacket(cluster, pageReports) {
  const example = cluster.examples[0] || '';
  const pageUrl = cluster.pages[0] || '';
  const matched = pageReports.find((p) => p.url === pageUrl);
  const screenshotRel = matched?.screenshots?.desktop?.viewport?.split('/').slice(-2).join('/') || null;
  return {
    pageUrl,
    screenshotRel,
    steps: [
      `Open ${pageUrl}`,
      'Open DevTools (F12 / Cmd+Opt+I)',
      'Go to the Console tab',
      'Reload the page',
      'Look for the error pattern below',
    ],
    expectedError: example,
  };
}
