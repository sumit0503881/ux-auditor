// Performance auditor — measures Web Vitals on each page, optionally with
// throttled-network emulation to mirror real Indian-mobile experience.
// The orchestrator passes ctx.perf = { lcp, cls, fcp, ... } captured during
// page load (set up by an init script in core/navigate.js); this auditor
// turns those numbers into findings.

const PERF_INIT_SCRIPT = `
(() => {
  if (window.__perfInstalled) return;
  window.__perfInstalled = true;
  window.__perf = { lcp: 0, cls: 0, fcp: 0, longTasks: 0, totalBlockingTime: 0 };
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        if (e.name === 'first-contentful-paint') window.__perf.fcp = e.startTime;
      }
    }).observe({ type: 'paint', buffered: true });
    new PerformanceObserver((list) => {
      const last = list.getEntries().at(-1);
      if (last) window.__perf.lcp = last.renderTime || last.loadTime || last.startTime;
    }).observe({ type: 'largest-contentful-paint', buffered: true });
    let cls = 0;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) if (!e.hadRecentInput) cls += e.value;
      window.__perf.cls = cls;
    }).observe({ type: 'layout-shift', buffered: true });
    let lt = 0, tbt = 0;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        lt++;
        if (e.duration > 50) tbt += (e.duration - 50);
      }
      window.__perf.longTasks = lt;
      window.__perf.totalBlockingTime = tbt;
    }).observe({ type: 'longtask', buffered: true });
  } catch (err) {}
})();
`;

export const PERF_INIT = PERF_INIT_SCRIPT;

export const NAME = 'performance';

export async function capturePerf(page) {
  return await page.evaluate(() => {
    const nav = performance.getEntriesByType('navigation')[0];
    const resources = performance.getEntriesByType('resource');
    const totalBytes = resources.reduce((acc, r) => acc + (r.transferSize || 0), 0);
    return {
      loadTime: nav ? nav.loadEventEnd - nav.startTime : null,
      domContentLoaded: nav ? nav.domContentLoadedEventEnd - nav.startTime : null,
      fcp: window.__perf?.fcp || 0,
      lcp: window.__perf?.lcp || 0,
      cls: window.__perf?.cls || 0,
      tbt: window.__perf?.totalBlockingTime || 0,
      longTasks: window.__perf?.longTasks || 0,
      transferKB: Math.round(totalBytes / 1024),
      resourceCount: resources.length,
    };
  }).catch(() => null);
}

export async function run(page, ctx) {
  const perf = ctx.perf;
  if (!perf) return [];

  const findings = [];
  const isThrottled = !!ctx.throttled;
  const where = isThrottled ? ' on throttled 4G connection' : '';

  // LCP thresholds (Google "good" ≤ 2.5s, "poor" ≥ 4s)
  if (perf.lcp > 4000) {
    findings.push({
      kind: 'perf-lcp-poor',
      severity: 'critical',
      title: `Page is very slow to render${where} (LCP ${(perf.lcp / 1000).toFixed(1)}s)`,
      pageUrl: ctx.url,
      whatBroken: `The biggest piece of content on the page (the hero image or first product card) takes ${(perf.lcp / 1000).toFixed(1)} seconds to appear${where}. Customers feel this as "page is broken".`,
      howToVerify: `Open ${ctx.url} on a slow connection or after clearing cache. The main content takes 4+ seconds to appear.`,
      whyItMatters: 'Each second of LCP costs 7-10% in conversion (Akamai). Sites at 4s+ LCP lose 20-40% of visitors before they see any product.',
      techDetails: { lcp: perf.lcp, throttled: isThrottled, suggestedFix: 'Compress hero image (use WebP/AVIF), add fetchpriority="high", reduce render-blocking JS/CSS, server-side render above-the-fold.' },
    });
  } else if (perf.lcp > 2500) {
    findings.push({
      kind: 'perf-lcp-needs-work',
      severity: 'high',
      title: `Page rendering is slow${where} (LCP ${(perf.lcp / 1000).toFixed(1)}s)`,
      pageUrl: ctx.url,
      whatBroken: `The biggest piece of content on the page takes ${(perf.lcp / 1000).toFixed(1)} seconds to appear${where} — above Google's "good" threshold of 2.5s.`,
      howToVerify: `Open ${ctx.url}. The main hero or product image takes longer than expected to appear.`,
      whyItMatters: 'Google\'s page-experience signal penalises slow LCP in search ranking. Customers also bounce more on slow pages.',
      techDetails: { lcp: perf.lcp, throttled: isThrottled, suggestedFix: 'Optimize the LCP element. Preload the hero image. Reduce render-blocking resources.' },
    });
  }

  if (perf.cls > 0.25) {
    findings.push({
      kind: 'perf-cls-high',
      severity: 'high',
      title: `Severe layout shift${where} (CLS ${perf.cls.toFixed(2)})`,
      pageUrl: ctx.url,
      whatBroken: `As the page loads, content jumps around significantly (CLS ${perf.cls.toFixed(2)}, ${(perf.cls / 0.1).toFixed(1)}× the Google "good" threshold of 0.1). Customers misclick because elements move under their cursor/finger.`,
      howToVerify: `Open ${ctx.url}. Watch the page during the first 2 seconds — content jumps as ads, images, or banners load in.`,
      whyItMatters: 'Layout shift causes mistaps. Mistapping "Add to Cart" while meaning to click "View" is a real and measurable conversion-loss path.',
      techDetails: { cls: perf.cls, suggestedFix: 'Reserve space for images and ads (set width/height attributes). Avoid inserting content above existing content. Preload web fonts.' },
    });
  } else if (perf.cls > 0.1) {
    findings.push({
      kind: 'perf-cls-medium',
      severity: 'medium',
      title: `Visible layout shift${where} (CLS ${perf.cls.toFixed(2)})`,
      pageUrl: ctx.url,
      whatBroken: `The page jumps slightly as it loads (CLS ${perf.cls.toFixed(2)}, above Google's "good" threshold of 0.1). Customers may misclick.`,
      howToVerify: `Open ${ctx.url}. Watch the first 2 seconds — minor content jumps occur.`,
      whyItMatters: 'Layout shift is a Core Web Vital — affects search ranking and customer comfort.',
      techDetails: { cls: perf.cls, suggestedFix: 'Audit the page for elements that load late (banners, ads, hero images) and reserve their space.' },
    });
  }

  if (perf.transferKB > 5120) {
    findings.push({
      kind: 'perf-page-weight-heavy',
      severity: isThrottled ? 'high' : 'medium',
      title: `Heavy page (${(perf.transferKB / 1024).toFixed(1)} MB transferred)${where}`,
      pageUrl: ctx.url,
      whatBroken: `The page transfers ${(perf.transferKB / 1024).toFixed(1)} MB. On Indian mobile connections (~1 Mbps real-world 4G) this is ${Math.round(perf.transferKB / 200)} seconds of just downloading.`,
      howToVerify: `Open ${ctx.url} on mobile data (not Wi-Fi). The page takes a long time to fully load.`,
      whyItMatters: 'Heavy pages waste customer data and battery. Indian customers on prepaid data plans notice immediately.',
      techDetails: { transferKB: perf.transferKB, suggestedFix: 'Audit largest assets. Compress images (WebP/AVIF). Lazy-load below-the-fold content. Drop unused JS/CSS.' },
    });
  }

  if (perf.tbt > 600) {
    findings.push({
      kind: 'perf-tbt-high',
      severity: 'medium',
      title: `Page is laggy to interact with${where} (TBT ${Math.round(perf.tbt)}ms)`,
      pageUrl: ctx.url,
      whatBroken: `The page's main thread is blocked for ${Math.round(perf.tbt)}ms during load by long JavaScript tasks. Tap/click is unresponsive during this period.`,
      howToVerify: `Open ${ctx.url}. Try to tap/click immediately after the page appears. There is a noticeable delay before clicks register.`,
      whyItMatters: 'Customers who tap on an unresponsive page often double-tap or give up. This is a leading cause of bounce on first visit.',
      techDetails: { tbt: perf.tbt, longTasks: perf.longTasks, suggestedFix: 'Audit JS bundles. Defer/async non-critical scripts. Code-split routes. Avoid heavy synchronous work during page load.' },
    });
  }

  return findings;
}
