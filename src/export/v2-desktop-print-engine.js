/**
 * CV Builder V2 desktop print adapter.
 *
 * Adapted from the established builder-desktop-engine.js Context/Styles/PDF
 * lifecycle. It retains the isolated iframe + browser print path and does not
 * call the mobile html2canvas/jsPDF pipeline.
 */

function createAbortError() {
  const error = new Error('Export was cancelled because the editor runtime was closed.');
  error.name = 'AbortError';
  return error;
}

function throwIfAborted(signal) {
  if (signal?.aborted) throw createAbortError();
}

function awaitWithAbort(value, signal) {
  throwIfAborted(signal);
  if (!signal) return Promise.resolve(value);
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      signal.removeEventListener('abort', onAbort);
      reject(createAbortError());
    };
    signal.addEventListener('abort', onAbort, { once: true });
    Promise.resolve(value).then(result => {
      signal.removeEventListener('abort', onAbort);
      resolve(result);
    }, error => {
      signal.removeEventListener('abort', onAbort);
      reject(error);
    });
  });
}

function assertPageView(view) {
  if (!view || view.consumer !== 'print' || !view.model || !Array.isArray(view.pages) ||
      view.pageCount !== view.model.pageCount || view.pages.length !== view.pageCount || view.pageCount < 1) {
    throw new Error('Export blocked: canonical semantic print page view is incomplete.');
  }
  view.pages.forEach((page, index) => {
    if (!page?.element?.cloneNode || page.index !== index + 1 || page.index !== view.model.pages[index]?.index) {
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

function waitForFrame(frame, timeoutMs = 15000, signal = null) {
  const win = frame.contentWindow;
  const doc = frame.contentDocument;
  const bounded = (promise, label) => new Promise((resolve, reject) => {
    let settled = false;
    const finish = (error, value) => {
      if (settled) return;
      settled = true;
      globalThis.clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      if (error) reject(error);
      else resolve(value);
    };
    const onAbort = () => finish(createAbortError());
    const timer = globalThis.setTimeout(
      () => finish(new Error('Print export timed out while waiting for ' + label + '.')), timeoutMs);
    signal?.addEventListener('abort', onAbort, { once: true });
    if (signal?.aborted) onAbort();
    Promise.resolve(promise).then(value => finish(null, value), error => finish(error));
  });
  const imageReady = image => bounded((async () => {
    if (!image.complete) {
      await new Promise((resolve, reject) => {
        let settled = false;
        const finish = error => {
          if (settled) return;
          settled = true;
          image.removeEventListener('load', onLoad);
          image.removeEventListener('error', onError);
          signal?.removeEventListener('abort', onAbort);
          if (error) reject(error);
          else resolve();
        };
        const onLoad = () => finish();
        const onError = () => finish();
        const onAbort = () => finish(createAbortError());
        image.addEventListener('load', onLoad, { once: true });
        image.addEventListener('error', onError, { once: true });
        signal?.addEventListener('abort', onAbort, { once: true });
        if (signal?.aborted) onAbort();
      });
    }
    if (image.decode) {
      try { await awaitWithAbort(image.decode(), signal); }
      catch (error) {
        if (error?.name === 'AbortError') throw error;
        // Image validation below reports a stable export error.
      }
    }
    throwIfAborted(signal);
    if (!image.complete || image.naturalWidth === 0) {
      throw new Error('Print export blocked: an image could not be prepared.');
    }
  })(), 'an image');
  const fontsReady = doc.fonts?.ready || Promise.resolve();
  return Promise.all([
    bounded(Promise.resolve(fontsReady), 'fonts'),
    ...Array.from(doc.images || []).map(imageReady)
  ]).then(() => awaitWithAbort(new Promise(resolve => win.requestAnimationFrame(() => win.requestAnimationFrame(resolve))), signal));
}

function escapeAttribute(value) {
  return String(value || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;')
    .replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function cleanName(name) {
  return String(name || 'Candidate').trim().replace(/[<>:"/\\|?*]/g, '').replace(/\s+/g, '_') || 'Candidate';
}

export async function printV2Desktop(view, options = {}) {
  throwIfAborted(options.signal);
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
  let fallbackTimer = null;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    if (fallbackTimer !== null) globalThis.clearTimeout(fallbackTimer);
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
    frameDoc.write('<!doctype html><html><head><meta charset="utf-8"><base href="' +
      escapeAttribute(doc.baseURI) + '"><title>' +
      title.replace(/[&<>"]/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[char])) +
      '</title><style>' + css + '</style><style>' +
      '@page{size:A4;margin:0}html,body{margin:0!important;padding:0!important;background:#fff!important}' +
      'body{-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
      '[data-v2-desktop-print-page]{box-sizing:border-box!important;width:210mm!important;height:297mm!important;min-height:297mm!important;max-height:297mm!important;overflow:hidden!important;position:relative!important;transform:none!important;margin:0!important;break-after:page;page-break-after:always}' +
      '[data-v2-desktop-print-page]:last-child{break-after:auto;page-break-after:auto}' +
      '</style></head><body>' + pages + '</body></html>');
    frameDoc.close();
    await waitForFrame(frame, Number(options.assetTimeoutMs) > 0 ? Number(options.assetTimeoutMs) : 15000, options.signal);
    throwIfAborted(options.signal);
    const printWindow = frame.contentWindow;
    printWindow.addEventListener('afterprint', cleanup, { once: true });
    // Start the fallback before print() because some browser shims emit afterprint synchronously.
    fallbackTimer = globalThis.setTimeout(cleanup, 30000);
    throwIfAborted(options.signal);
    printWindow.focus();
    printWindow.print();
    return Object.freeze({ status: 'print-dialog-opened', engine: 'v2-desktop-browser-print', pageCount: view.pageCount });
  } catch (error) {
    cleanup();
    throw error;
  }
}
