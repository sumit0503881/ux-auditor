// Page-state fingerprinting — used to detect whether a click did anything.

export async function fingerprint(page) {
  const url = page.url();
  const dom = await page.evaluate(() => ({
    bodyLen: (document.body?.innerText || '').length,
    modalCount: document.querySelectorAll('[role="dialog"], [aria-modal="true"], .modal, .ant-modal, .MuiDialog-root, .v-dialog').length,
    drawerCount: document.querySelectorAll('.drawer.open, .ant-drawer-open, [aria-expanded="true"][role="navigation"]').length,
    scrollY: window.scrollY,
    bodyHeight: document.body?.scrollHeight || 0,
  })).catch(() => ({ bodyLen: 0, modalCount: 0, drawerCount: 0, scrollY: 0, bodyHeight: 0 }));
  return { url, ...dom };
}

export function diffFingerprints(before, after) {
  return {
    urlChanged: before.url !== after.url,
    modalOpened: after.modalCount > before.modalCount,
    drawerOpened: after.drawerCount > before.drawerCount,
    bodyChanged: Math.abs(after.bodyLen - before.bodyLen) > 200,
    heightChanged: Math.abs(after.bodyHeight - before.bodyHeight) > 200,
  };
}

export function clickHadEffect(diff) {
  return diff.urlChanged || diff.modalOpened || diff.drawerOpened || diff.bodyChanged || diff.heightChanged;
}
