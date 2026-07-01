// Maps a page URL to the corresponding key in UX_CONTENT (from src/ux/content.js).
// Add new mappings here as new buyer apps are configured.

export function pageTypeKey(url) {
  try {
    const u = new URL(url);
    if (u.pathname === '/' || u.pathname === '') return '1-homepage';
    if (u.pathname.startsWith('/deals')) return '2-deals';
    if (u.pathname === '/categories') {
      const p = u.searchParams.get('parent');
      if (p === 'fashion') return '3-fashion-category';
      if (p === 'grocery') return '4-grocery-category';
      if (p === 'electronics') return '5-electronics-category';
    }
    if (u.pathname.includes('/products/')) {
      if (/SKU6EF34110/.test(u.pathname)) return '6-pdp-fashion-6';
      if (/SKU23FD3C61|SKUA3BA2D2E/.test(u.pathname)) return '8-pdp-grocery-8';
      if (/SKU1D6B3E57/.test(u.pathname)) return '10-pdp-electronics-10';
      // Default: use grocery PDP content as a fallback for any unknown PDP
      return '8-pdp-grocery-8';
    }
  } catch {}
  return null;
}
