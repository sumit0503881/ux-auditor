// Conversion Benchmark Checklist
// Each check returns: { status: 'pass'|'fail'|'partial'|'na', evidence, bboxes }
// Checks are derived from patterns shared by high-conversion consumer e-commerce
// apps (Amazon, Flipkart, Swiggy, Zomato, Blinkit, Myntra, Meesho, etc.)

const PAGE_HOMEPAGE = (url) => {
  try {
    const u = new URL(url);
    return u.pathname === '/' || /^\/(en|hi)\/?$/.test(u.pathname);
  } catch { return false; }
};

const VIEWPORT = { w: 1440, h: 900 };

async function runInPage(page, fn, ...args) {
  return page.evaluate(fn, ...args).catch(() => null);
}

const CHECKS = [
  // === HOMEPAGE ABOVE THE FOLD ===
  {
    id: 'home-search-prominent',
    category: 'Homepage Above-the-Fold',
    title: 'Search bar prominent above the fold',
    why: 'Search drives 30-50% of e-commerce conversions; users who search convert 2-3× higher than browsers.',
    relevantOn: 'homepage',
    test: async (page, ctx) => {
      const r = await runInPage(page, (vh) => {
        const inputs = [...document.querySelectorAll('input[type="search"], input[type="text"], input[placeholder*="search" i], [role="searchbox"]')];
        const visible = inputs.filter((i) => {
          const r = i.getBoundingClientRect();
          return r.top < vh && r.width > 100 && r.height > 0;
        });
        if (!visible.length) return { found: false };
        const top = visible[0];
        const r = top.getBoundingClientRect();
        return {
          found: true,
          width: r.width,
          atTop: r.top < 200,
          hasPlaceholder: !!top.getAttribute('placeholder'),
          placeholder: top.getAttribute('placeholder') || '',
          bbox: { x: r.left, y: r.top, w: r.width, h: r.height },
        };
      }, VIEWPORT.h);
      if (!r) return { status: 'na' };
      if (!r.found) return { status: 'fail', evidence: 'No visible search field above the fold' };
      const ok = r.atTop && r.width > 200;
      return {
        status: ok ? 'pass' : 'partial',
        evidence: `Search ${r.atTop ? 'at top' : 'lower in page'}, width ${Math.round(r.width)}px${r.hasPlaceholder ? `, placeholder: "${r.placeholder}"` : ', no placeholder hint'}`,
        bboxes: r.bbox ? [{ ...r.bbox, label: 'Search', kind: 'positive' }] : [],
      };
    },
  },
  {
    id: 'home-location-pill',
    category: 'Homepage Above-the-Fold',
    title: 'Location selector shows current pincode/area',
    why: 'Quick-commerce shoppers need to confirm delivery area instantly; hidden location selectors raise drop-off.',
    relevantOn: 'homepage',
    test: async (page) => {
      const r = await runInPage(page, () => {
        const all = [...document.querySelectorAll('button, a, [role="button"], div, span')];
        const candidates = all.filter((el) => {
          const t = (el.innerText || '').trim();
          if (t.length < 4 || t.length > 80) return false;
          return /deliver|location|pincode|address|delivering|deliver to/i.test(t);
        });
        if (!candidates.length) return { found: false };
        const top = candidates.find((e) => e.getBoundingClientRect().top < 200) || candidates[0];
        const text = (top.innerText || '').trim().slice(0, 120);
        const hasPin = /\b\d{6}\b/.test(text);
        const hasArea = /\b(delhi|mumbai|bengaluru|bangalore|chennai|kolkata|hyderabad|noida|gurgaon|gurugram|pune)\b/i.test(text);
        const bbox = top.getBoundingClientRect();
        return {
          found: true,
          text,
          hasPin,
          hasArea,
          bbox: { x: bbox.left, y: bbox.top, w: bbox.width, h: bbox.height },
        };
      });
      if (!r) return { status: 'na' };
      if (!r.found) return { status: 'fail', evidence: 'No location selector detected near the top of the page' };
      const ok = r.hasPin || r.hasArea;
      return {
        status: ok ? 'pass' : 'partial',
        evidence: `Location text: "${r.text}" (${r.hasPin ? 'shows pincode' : r.hasArea ? 'shows city' : 'placeholder only — no current location set'})`,
        bboxes: [{ ...r.bbox, label: 'Location', kind: ok ? 'positive' : 'warn' }],
      };
    },
  },
  {
    id: 'home-products-above-fold',
    category: 'Homepage Above-the-Fold',
    title: 'Products or category tiles visible above the fold (not just promo banner)',
    why: 'Repeat shoppers want to start browsing immediately. Hero-only homepages cost 10-20% in homepage→category CTR.',
    relevantOn: 'homepage',
    test: async (page, ctx) => {
      const r = await runInPage(page, (vh) => {
        const cards = [...document.querySelectorAll('a[href], [class*="card" i], [class*="tile" i], [class*="product" i], [class*="category" i]')];
        const aboveFold = cards.filter((el) => {
          const r = el.getBoundingClientRect();
          if (r.top < 0 || r.top > vh) return false;
          if (r.width < 80 || r.height < 80) return false;
          const hasImg = el.querySelector('img');
          const hasText = (el.innerText || '').trim().length > 1;
          return hasImg && hasText;
        });
        const carousels = [...document.querySelectorAll('[class*="carousel" i], [class*="banner" i], [class*="hero" i], [class*="slider" i]')];
        const carouselArea = carousels.reduce((acc, el) => {
          const r = el.getBoundingClientRect();
          if (r.top < 0 || r.top > vh) return acc;
          return acc + Math.min(r.height, vh) * r.width;
        }, 0);
        const totalAreaAboveFold = window.innerWidth * vh;
        return {
          tileCount: aboveFold.length,
          carouselSharePct: Math.round((carouselArea / totalAreaAboveFold) * 100),
        };
      }, VIEWPORT.h);
      if (!r) return { status: 'na' };
      if (r.tileCount >= 4 && r.carouselSharePct < 60) {
        return { status: 'pass', evidence: `${r.tileCount} category/product tiles visible above the fold; carousel takes ${r.carouselSharePct}% of viewport` };
      }
      if (r.tileCount > 0) {
        return { status: 'partial', evidence: `Only ${r.tileCount} tiles above the fold; carousel/banner takes ${r.carouselSharePct}% of viewport — may dominate` };
      }
      return { status: 'fail', evidence: `No browsing entry points above the fold; carousel takes ${r.carouselSharePct}% of viewport` };
    },
  },
  {
    id: 'home-trust-strip',
    category: 'Trust Signals',
    title: 'Trust strip visible (free delivery / returns / secure payment / verified)',
    why: 'Trust badges increase first-purchase conversion 5-15%. Standard pattern across all top consumer apps.',
    relevantOn: 'homepage',
    test: async (page) => {
      const r = await runInPage(page, () => {
        const text = (document.body?.innerText || '').slice(0, 8000).toLowerCase();
        const signals = {
          freeDelivery: /free delivery|free shipping|delivery free/.test(text),
          deliveryTime: /\d+\s?(min|hr|hour|day)s? (delivery|to deliver)|deliver(y|ed) in \d/.test(text),
          returns: /(easy|free|hassle\W?free)? ?return(s)?|return policy/.test(text),
          securePayment: /secure (payment|checkout)|safe payment|100% (secure|safe)/.test(text),
          verifiedSeller: /verified seller|trusted seller|certified seller/.test(text),
          noHidden: /no hidden|no surge|no convenience/.test(text),
          ratingsShown: /[★⭐]\s*\d|\d\s*\/\s*5\s*(rating|stars?)/.test(text),
        };
        const count = Object.values(signals).filter(Boolean).length;
        return { signals, count };
      });
      if (!r) return { status: 'na' };
      if (r.count >= 3) return { status: 'pass', evidence: `Found ${r.count} trust signals: ${Object.entries(r.signals).filter(([,v])=>v).map(([k])=>k).join(', ')}` };
      if (r.count >= 1) return { status: 'partial', evidence: `Only ${r.count} trust signal(s) visible; recommend at least 3 (free delivery, returns, secure payment)` };
      return { status: 'fail', evidence: 'No trust signals (free delivery / returns / secure payment / ratings) detected on homepage' };
    },
  },
  {
    id: 'home-reorder-or-recent',
    category: 'Homepage Above-the-Fold',
    title: 'Reorder or "recently viewed" widget for repeat shoppers',
    why: 'Reorder/recently-viewed drive 20-40% of revenue in mature e-commerce. Critical for category-team metrics.',
    relevantOn: 'homepage',
    test: async (page) => {
      const r = await runInPage(page, () => {
        const text = (document.body?.innerText || '').toLowerCase();
        const has = /(re-?order|order again|buy again|recently viewed|continue shopping|your last order|reorder now)/.test(text);
        return { has };
      });
      if (!r) return { status: 'na' };
      return r.has
        ? { status: 'pass', evidence: 'Reorder / recently-viewed widget detected' }
        : { status: 'fail', evidence: 'No reorder or recently-viewed widget — major repeat-purchase driver missing' };
    },
  },

  // === SEARCH & DISCOVERY ===
  {
    id: 'search-placeholder-suggests',
    category: 'Search & Discovery',
    title: 'Search field has a smart placeholder/suggestion',
    why: 'A placeholder like "Search for chips" doubles as a discovery hint; lifts search activation by 10-20%.',
    relevantOn: 'any',
    test: async (page) => {
      const r = await runInPage(page, () => {
        const inputs = [...document.querySelectorAll('input[type="search"], input[placeholder*="search" i]')];
        const ph = inputs.map((i) => i.getAttribute('placeholder') || '').filter(Boolean);
        const interesting = ph.find((p) => p.length > 8 && /(for|try|find)\b/i.test(p));
        return { placeholders: ph.slice(0, 3), interesting };
      });
      if (!r || !r.placeholders.length) return { status: 'na' };
      if (r.interesting) return { status: 'pass', evidence: `Smart placeholder: "${r.interesting}"` };
      return { status: 'partial', evidence: `Generic placeholder(s): ${r.placeholders.map((p) => `"${p}"`).join(', ')} — recommend a discovery hint like "Search for chips"` };
    },
  },

  // === PRODUCT CARDS ===
  {
    id: 'cards-show-price',
    category: 'Product Cards',
    title: 'Product cards display price clearly',
    why: 'Cards without prices force the user into the PDP just to compare — adds 1-2 taps per browse session.',
    relevantOn: 'any',
    test: async (page) => {
      const r = await runInPage(page, () => {
        const candidates = [...document.querySelectorAll('[class*="card" i], [class*="product" i], [class*="item" i]')]
          .filter((el) => {
            const r = el.getBoundingClientRect();
            return r.width > 100 && r.height > 100 && el.querySelector('img');
          })
          .slice(0, 30);
        if (!candidates.length) return { detected: false };
        const withPrice = candidates.filter((el) => /(₹|rs\.?|inr|\$)\s*\d/i.test(el.innerText || ''));
        return { detected: true, total: candidates.length, withPrice: withPrice.length };
      });
      if (!r || !r.detected) return { status: 'na' };
      const pct = (r.withPrice / r.total) * 100;
      if (pct >= 80) return { status: 'pass', evidence: `${r.withPrice}/${r.total} card-like elements show a price` };
      if (pct >= 30) return { status: 'partial', evidence: `${r.withPrice}/${r.total} cards show a price — inconsistent` };
      return { status: 'fail', evidence: `Only ${r.withPrice}/${r.total} cards show a price` };
    },
  },
  {
    id: 'cards-show-discount',
    category: 'Product Cards',
    title: 'Discount % or MRP-strikethrough visible on cards',
    why: 'Showing original price + discount % drives impulse purchase. Standard across Flipkart, Myntra, Meesho, BigBasket.',
    relevantOn: 'any',
    test: async (page) => {
      const r = await runInPage(page, () => {
        const html = document.body.innerHTML.toLowerCase();
        const hasDiscountPct = /\d{1,2}\s?% ?off/.test(html);
        const hasStrike = /<s>|<del>|text-decoration:\s*line-through/.test(html);
        return { hasDiscountPct, hasStrike };
      });
      if (!r) return { status: 'na' };
      if (r.hasDiscountPct && r.hasStrike) return { status: 'pass', evidence: 'Both % off and strikethrough MRP detected' };
      if (r.hasDiscountPct || r.hasStrike) return { status: 'partial', evidence: r.hasDiscountPct ? 'Discount % shown but no MRP strikethrough' : 'Strikethrough used but no explicit % off' };
      return { status: 'fail', evidence: 'No discount/MRP-strikethrough pattern detected' };
    },
  },
  {
    id: 'cards-show-rating',
    category: 'Product Cards',
    title: 'Ratings / reviews visible on cards',
    why: 'Star ratings on cards lift CTR 10-30%. Social proof is the cheapest conversion driver to add.',
    relevantOn: 'any',
    test: async (page) => {
      const r = await runInPage(page, () => {
        const text = document.body?.innerText || '';
        const stars = (text.match(/[★⭐]/g) || []).length;
        const ratings = (text.match(/\b[1-5](?:\.\d)?\s*\/\s*5\b/g) || []).length + (text.match(/\b[1-5]\.\d\s?(★|⭐|stars?|rating)/gi) || []).length;
        const reviewCounts = (text.match(/\(\s?\d+\s?(reviews?|ratings?)\s?\)/gi) || []).length;
        return { stars, ratings, reviewCounts };
      });
      if (!r) return { status: 'na' };
      const total = r.stars + r.ratings + r.reviewCounts;
      if (total >= 5) return { status: 'pass', evidence: `${r.stars} star glyphs, ${r.ratings} rating texts, ${r.reviewCounts} review counts on page` };
      if (total >= 1) return { status: 'partial', evidence: `Only ${total} rating/review references — sparse social proof` };
      return { status: 'fail', evidence: 'No ratings or review counts visible' };
    },
  },
  {
    id: 'cards-show-delivery-estimate',
    category: 'Product Cards',
    title: 'Delivery estimate visible (per card or per page)',
    why: 'Delivery time is a top-3 conversion driver in Indian quick-commerce. Visible delivery estimates reduce cart abandonment.',
    relevantOn: 'any',
    test: async (page) => {
      const r = await runInPage(page, () => {
        const text = (document.body?.innerText || '').toLowerCase();
        const has = /(\d+\s?(min|mins|minutes|hr|hours|hrs|days?))\s?(delivery|to deliver|ship|by|in)|free delivery|next day|same day|within \d+/.test(text)
          || /(deliver in|delivers in|delivery in|ETA)/.test(text);
        return { has };
      });
      if (!r) return { status: 'na' };
      return r.has
        ? { status: 'pass', evidence: 'Delivery estimate phrasing detected' }
        : { status: 'fail', evidence: 'No delivery estimate visible (e.g., "10 min", "next day", "free delivery") — high-impact gap' };
    },
  },
  {
    id: 'cards-show-cta',
    category: 'Product Cards',
    title: 'Add-to-cart / Order CTA on listing cards',
    why: 'A direct CTA on the card removes 1-2 taps and lifts add-to-cart rate by 15-25%.',
    relevantOn: 'any',
    test: async (page) => {
      const r = await runInPage(page, () => {
        const buttons = [...document.querySelectorAll('button, [role="button"]')];
        const hasAdd = buttons.some((b) => /\b(add|add to cart|add to bag|order|buy|order now|book)\b/i.test((b.innerText || '').trim()));
        return { hasAdd };
      });
      if (!r) return { status: 'na' };
      return r.hasAdd
        ? { status: 'pass', evidence: 'Add/Order/Buy button detected' }
        : { status: 'fail', evidence: 'No Add-to-cart / Order CTA found on the page' };
    },
  },

  // === NAVIGATION ===
  {
    id: 'nav-cart-icon',
    category: 'Navigation',
    title: 'Cart icon visible (with count badge ideally)',
    why: 'A visible cart anchors the purchase intent. Cart-count badges remind users of items left mid-flow.',
    relevantOn: 'any',
    test: async (page) => {
      const r = await runInPage(page, () => {
        const els = [...document.querySelectorAll('a, button, [aria-label*="cart" i]')];
        const cart = els.find((el) => {
          const t = (el.innerText || '').toLowerCase();
          const a = (el.getAttribute('aria-label') || '').toLowerCase();
          const href = (el.getAttribute('href') || '').toLowerCase();
          const cls = (el.className || '').toString().toLowerCase();
          return /\bcart|bag|basket\b/.test(t + ' ' + a + ' ' + href + ' ' + cls);
        });
        if (!cart) return { found: false };
        const r = cart.getBoundingClientRect();
        const hasBadge = !!cart.querySelector('[class*="badge" i], [class*="count" i], sup');
        return { found: true, hasBadge, bbox: { x: r.left, y: r.top, w: r.width, h: r.height } };
      });
      if (!r) return { status: 'na' };
      if (!r.found) return { status: 'fail', evidence: 'No cart icon detected on the page' };
      return { status: r.hasBadge ? 'pass' : 'partial', evidence: r.hasBadge ? 'Cart with count badge' : 'Cart present, no count badge', bboxes: [{ ...r.bbox, label: 'Cart', kind: 'positive' }] };
    },
  },
  {
    id: 'nav-bottom-mobile',
    category: 'Navigation',
    title: 'Bottom nav on mobile (Home / Category / Search / Cart / Account)',
    why: 'Bottom nav is the universal mobile commerce pattern; absence raises navigation friction.',
    relevantOn: 'any',
    runOnViewport: 'mobile',
    test: async (page) => {
      const r = await runInPage(page, (vh) => {
        const all = [...document.querySelectorAll('nav, [role="navigation"], div, footer')];
        const stickyBottom = all.find((el) => {
          const r = el.getBoundingClientRect();
          const s = getComputedStyle(el);
          return r.top > vh - 120 && r.bottom > vh - 20 && r.width > vh * 0.5 && (s.position === 'fixed' || s.position === 'sticky');
        });
        if (!stickyBottom) return { found: false };
        const text = (stickyBottom.innerText || '').toLowerCase();
        const items = ['home', 'categor', 'search', 'cart|bag|basket', 'account|profile|orders'];
        const hits = items.filter((p) => new RegExp(p).test(text)).length;
        return { found: true, hits };
      }, VIEWPORT.h);
      if (!r) return { status: 'na' };
      if (!r.found) return { status: 'fail', evidence: 'No sticky bottom navigation detected on mobile' };
      if (r.hits >= 4) return { status: 'pass', evidence: `Bottom nav with ${r.hits}/5 standard items` };
      return { status: 'partial', evidence: `Bottom nav present but only ${r.hits}/5 standard items detected` };
    },
  },
  {
    id: 'nav-categories-discoverable',
    category: 'Navigation',
    title: 'Top categories discoverable in 1 click',
    why: 'Top-N categories should be reachable without going through search; otherwise category-team merch effort is wasted.',
    relevantOn: 'homepage',
    test: async (page) => {
      const r = await runInPage(page, () => {
        const categoryWords = ['fashion','grocery','electronics','food','restaurants','beauty','health','mobile','home','kitchen','beverage','snacks'];
        const links = [...document.querySelectorAll('a[href]')];
        const matches = links.filter((a) => {
          const t = (a.innerText || '').toLowerCase().trim();
          return categoryWords.some((w) => t.includes(w));
        });
        return { count: matches.length };
      });
      if (!r) return { status: 'na' };
      if (r.count >= 4) return { status: 'pass', evidence: `${r.count} category links detected on homepage` };
      if (r.count >= 1) return { status: 'partial', evidence: `Only ${r.count} category links detected` };
      return { status: 'fail', evidence: 'No category links found on homepage' };
    },
  },

  // === MOBILE UX ===
  {
    id: 'mobile-tap-targets',
    category: 'Mobile UX',
    title: 'Tap targets ≥44×44 px',
    why: 'Apple HIG and Google Material both mandate 44px minimum. Smaller targets = mistapped CTAs = lost orders.',
    relevantOn: 'any',
    test: async (page) => {
      const r = await runInPage(page, () => {
        const buttons = [...document.querySelectorAll('button, a, [role="button"]')]
          .filter((el) => {
            const r = el.getBoundingClientRect();
            const s = getComputedStyle(el);
            return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
          });
        const small = buttons.filter((el) => {
          const r = el.getBoundingClientRect();
          return (r.width < 44 || r.height < 44);
        });
        const smallBboxes = small.slice(0, 12).map((el) => {
          const r = el.getBoundingClientRect();
          return { x: r.left, y: r.top, w: r.width, h: r.height, label: `${Math.round(r.width)}×${Math.round(r.height)}` };
        });
        return { total: buttons.length, small: small.length, bboxes: smallBboxes };
      });
      if (!r || !r.total) return { status: 'na' };
      const pct = Math.round((r.small / r.total) * 100);
      if (r.small <= 5) return { status: 'pass', evidence: `${r.small}/${r.total} tap targets below 44px (${pct}%)` };
      if (pct < 25) return { status: 'partial', evidence: `${r.small}/${r.total} tap targets below 44px (${pct}%)`, bboxes: r.bboxes.map((b) => ({ ...b, kind: 'warn' })) };
      return { status: 'fail', evidence: `${r.small}/${r.total} tap targets below 44px (${pct}%) — heavy mistap risk on mobile`, bboxes: r.bboxes.map((b) => ({ ...b, kind: 'fail' })) };
    },
  },
  {
    id: 'mobile-no-zoom-disabled',
    category: 'Mobile UX',
    title: 'Pinch-zoom not disabled (accessibility + low-vision users)',
    why: 'Disabling zoom blocks low-vision shoppers; also a WCAG fail.',
    relevantOn: 'any',
    test: async (page) => {
      const r = await runInPage(page, () => {
        const v = document.querySelector('meta[name="viewport"]');
        if (!v) return { ok: true, content: '' };
        const c = (v.getAttribute('content') || '').toLowerCase();
        const blocks = c.includes('user-scalable=no') || /maximum-scale=1(\.0)?\b/.test(c);
        return { ok: !blocks, content: c };
      });
      if (!r) return { status: 'na' };
      if (r.ok) return { status: 'pass', evidence: 'Zoom not disabled' };
      return { status: 'fail', evidence: `Viewport meta blocks zoom: "${r.content}"` };
    },
  },

  // === PERFORMANCE BENCHMARKS (anchored to Indian mobile reality) ===
  {
    id: 'perf-lcp-budget',
    category: 'Performance',
    title: 'LCP ≤ 2.5s (Google "good" threshold)',
    why: 'Pages above 2.5s LCP feel sluggish on mid-range Android + 4G. Each second of LCP costs ~7% conversion (Akamai).',
    relevantOn: 'any',
    test: async (page, ctx) => {
      const lcp = ctx.perf?.lcp || 0;
      if (!lcp) return { status: 'na' };
      if (lcp <= 2500) return { status: 'pass', evidence: `LCP ${Math.round(lcp)}ms` };
      if (lcp <= 4000) return { status: 'partial', evidence: `LCP ${Math.round(lcp)}ms — above Google "good" (2.5s), below "poor" (4s)` };
      return { status: 'fail', evidence: `LCP ${Math.round(lcp)}ms — above Google "poor" (4s); roughly ${Math.round((lcp - 2500) / 1000 * 7)}% conversion at risk` };
    },
  },
  {
    id: 'perf-cls-budget',
    category: 'Performance',
    title: 'CLS ≤ 0.1 (no jarring layout shift)',
    why: 'Layout shift causes mistaps — the user clicks the wrong thing because the page jumps. Direct conversion damage.',
    relevantOn: 'any',
    test: async (page, ctx) => {
      const cls = ctx.perf?.cls || 0;
      if (cls <= 0.1) return { status: 'pass', evidence: `CLS ${cls.toFixed(3)}` };
      if (cls <= 0.25) return { status: 'partial', evidence: `CLS ${cls.toFixed(3)} — above Google "good" (0.1), below "poor" (0.25)` };
      return { status: 'fail', evidence: `CLS ${cls.toFixed(3)} — ${(cls / 0.1).toFixed(1)}× the Google "good" threshold; expect mistaps and frustration` };
    },
  },
  {
    id: 'perf-page-weight',
    category: 'Performance',
    title: 'Page weight ≤ 2 MB on mid-range mobile',
    why: 'Indian users on 4G download ~1 MB/sec real-world. Heavy pages = users abandon before products load.',
    relevantOn: 'any',
    test: async (page, ctx) => {
      const kb = ctx.perf?.transferKB || 0;
      if (!kb) return { status: 'na' };
      if (kb <= 2048) return { status: 'pass', evidence: `${kb} KB transferred` };
      if (kb <= 5120) return { status: 'partial', evidence: `${kb} KB transferred — above 2 MB budget; ~3-5s extra on 4G` };
      return { status: 'fail', evidence: `${kb} KB transferred — heavy; ~5-10s extra on 4G; abandonment risk` };
    },
  },

  // === ANALYTICS / OBSERVABILITY ===
  {
    id: 'analytics-loads-cleanly',
    category: 'Observability',
    title: 'Analytics endpoints load successfully',
    why: 'Without working analytics, the buyer-app PM is blind. Improvements cannot be measured. Highest-priority backend issue.',
    relevantOn: 'any',
    test: async (page, ctx) => {
      const fails = (ctx.networkFailures || []).filter((f) => /google-analytics|analytics|amplitude|segment|mixpanel|hotjar|clarity|cloudflareinsights|conversionsapigateway|mpc-prod/i.test(f.url));
      const cspBlocks = (ctx.consoleEvents || []).filter((c) => /content security policy|csp/i.test(c.text) && /analytics|amplitude|segment|mixpanel|hotjar|google\.com\/g\/collect|cloudflareinsights|conversionsapi/i.test(c.text));
      const total = fails.length + cspBlocks.length;
      if (total === 0) return { status: 'pass', evidence: 'No analytics-related network or CSP failures detected' };
      const domains = new Set();
      for (const f of fails) try { domains.add(new URL(f.url).host); } catch {}
      for (const c of cspBlocks) {
        const m = c.text.match(/https?:\/\/([^\s'"\/]+)/);
        if (m) domains.add(m[1]);
      }
      return { status: 'fail', evidence: `${total} analytics requests blocked or failed across ${domains.size} domains: ${[...domains].slice(0, 5).join(', ')}. Buyer-app PM is collecting incomplete or zero telemetry.` };
    },
  },

  // === EMPTY/ERROR STATES (best-effort detection) ===
  {
    id: 'images-load',
    category: 'Visual Integrity',
    title: 'Product/promo images load successfully',
    why: 'Broken product images are the most embarrassing customer-visible defect. Direct conversion damage on every miss.',
    relevantOn: 'any',
    test: async (page) => {
      const r = await runInPage(page, () => {
        const imgs = [...document.querySelectorAll('img')]
          .filter((i) => {
            const r = i.getBoundingClientRect();
            return r.width > 50 && r.height > 50;
          });
        const broken = imgs.filter((i) => i.naturalWidth === 0 && i.naturalHeight === 0);
        const bboxes = broken.slice(0, 8).map((el) => {
          const r = el.getBoundingClientRect();
          return { x: r.left, y: r.top, w: r.width, h: r.height, label: 'Broken image', kind: 'fail' };
        });
        return { total: imgs.length, broken: broken.length, bboxes };
      });
      if (!r || !r.total) return { status: 'na' };
      if (r.broken === 0) return { status: 'pass', evidence: `All ${r.total} visible images loaded` };
      const pct = Math.round((r.broken / r.total) * 100);
      return { status: 'fail', evidence: `${r.broken}/${r.total} visible images broken (${pct}%)`, bboxes: r.bboxes };
    },
  },
];

export async function runConversionChecklist(pageReport) {
  const out = [];
  if (!pageReport.navOk) return out;
  const ctx = {
    perf: pageReport.perf,
    networkFailures: pageReport.networkFailures,
    consoleEvents: pageReport.consoleEvents,
    isHomepage: PAGE_HOMEPAGE(pageReport.finalUrl || pageReport.url),
  };
  for (const check of CHECKS) {
    if (check.relevantOn === 'homepage' && !ctx.isHomepage) continue;
    try {
      const result = await check.test(pageReport.page, ctx);
      out.push({
        id: check.id,
        category: 'conversion',
        checkCategory: check.category,
        title: check.title,
        why: check.why,
        status: result.status,
        evidence: result.evidence || '',
        bboxes: result.bboxes || [],
      });
    } catch (err) {
      out.push({
        id: check.id,
        category: 'conversion',
        checkCategory: check.category,
        title: check.title,
        why: check.why,
        status: 'na',
        evidence: `Check crashed: ${err.message}`,
        bboxes: [],
      });
    }
  }
  return out;
}

export const CHECK_CATEGORIES = [
  'Homepage Above-the-Fold',
  'Trust Signals',
  'Search & Discovery',
  'Product Cards',
  'Navigation',
  'Mobile UX',
  'Performance',
  'Observability',
  'Visual Integrity',
];
