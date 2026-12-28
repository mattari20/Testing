/**
 * CV Builder V2 desktop print adapter.
 *
 * Adapted from the established builder-desktop-engine.js Context/Styles/PDF
 * lifecycle. It retains the isolated iframe + browser print path and does not
 * call the mobile html2canvas/jsPDF pipeline.
 */
function assertPageView(view) {
  if (!view || view.consumer !== 'print' || !view.model || !Array.isArray(view.pages) ||
      view.pageCount !== view.model.pageCount || view.pages.length !== view.pageCount || view.pageCount < 1) {
    throw new Error('Export blocked: canonical semantic print page view is incomplete.');
  }
  view.pages.forEach((page, index) => {
    if (!page?.element?.cloneNode || page.index !== index || page.index !== view.model.pages[index]?.index) {
      throw new Error('Export blocked: semantic print page order is invalid.');
    }
  });
}

function collectStyles(doc) {
  const rules = [];
  for (const sheet of Array.from(doc.styleSheets || [])) {
    try { rules.push(Array.from(sheet.cssRules || []).map(rule => rule.cssText).join('\n')); }
    catch { if (sheet.href) rules.push('@import url(' + JSON.stringify(sheet.href) + ');'); }
  }
  for (const style of Array.from(doc.querySelectorAll('style'))) rules.push(style.textContent || '');
  return rules.join('\n');
}

function waitForFrame(frame) {
  const win = frame.contentWindow;
  const doc = frame.contentDocument;
  const images = Array.from(doc.images || []);
  return Promise.all([
    doc.fonts?.ready || Promise.resolve(),
    ...images.map(image => image.complete ? Promise.resolve() : new Promise(resolve => {
      image.addEventListener('load', resolve, { once: true });
      image.addEventListener('error', resolve, { once: true });
    }))
  ]).then(() => new Promise(resolve => win.requestAnimationFrame(() => win.requestAnimationFrame(resolve))));
}

function cleanName(name) {
  return String(name || 'Candidate').trim().replace(/[<>:"/\\|?*]/g, '').replace(/\s+/g, '_') || 'Candidate';
}

export async function printV2Desktop(view, options = {}) {
  assertPageView(view);
  const doc = options.document || globalThis.document;
  if (!doc?.body) throw new Error('A browser document is required for desktop print.');
  const frame = doc.createElement('iframe');
  frame.setAttribute('title', 'CV Builder V2 print document');
  Object.assign(frame.style, {
    position: 'fixed', right: '0', bottom: '0', width: '1px', height: '1px',
    border: '0', opacity: '0', pointerEvents: 'none'
  });
  doc.body.appendChild(frame);
  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    frame.remove();
  };
  try {
    const frameDoc = frame.contentDocument;
    const title = 'CV_' + cleanName(options.candidateName || view.model.candidateName) + '_by-eStudent.pk';
    const pages = view.pages.map((item, index) => {
      const page = item.element.cloneNode(true);
      page.hidden = false;
      page.setAttribute('data-v2-desktop-print-page', String(index + 1));
      page.querySelectorAll('[contenteditable]').forEach(node => node.removeAttribute('contenteditable'));
      page.querySelectorAll('[data-v2-preview-edit],[data-v2-preview-target]').forEach(node => {
        node.removeAttribute('data-v2-preview-edit');
        node.removeAttribute('data-v2-preview-target');
      });
      return page.outerHTML;
    }).join('');
    const css = collectStyles(doc);
    frameDoc.open();
    frameDoc.write('<!doctype html><html><head><meta charset="utf-8"><title>' +
      title.replace(/[&<>"]/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[char])) +
      '</title><style>' + css + '</style><style>' +
      '@page{size:A4;margin:0}html,body{margin:0!important;padding:0!important;background:#fff!important}' +
      'body{-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
      '[data-v2-desktop-print-page]{display:block!important;box-sizing:border-box!important;width:210mm!important;height:297mm!important;min-height:297mm!important;max-height:297mm!important;overflow:hidden!important;position:relative!important;transform:none!important;margin:0!important;break-after:page;page-break-after:always}' +
      '[data-v2-desktop-print-page]:last-child{break-after:auto;page-break-after:auto}' +
      '</style></head><body>' + pages + '</body></html>');
    frameDoc.close();
    await waitForFrame(frame);
    const printWindow = frame.contentWindow;
    const afterPrint = () => cleanup();
    printWindow.addEventListener('afterprint', afterPrint, { once: true });
    printWindow.focus();
    printWindow.print();
    // Some browsers do not emit afterprint consistently; this is a safety cleanup.
    globalThis.setTimeout(cleanup, 30000);
    return Object.freeze({ status: 'print-dialog-opened', engine: 'v2-desktop-browser-print', pageCount: view.pageCount });
  } catch (error) {
    cleanup();
    throw error;
  }
}
