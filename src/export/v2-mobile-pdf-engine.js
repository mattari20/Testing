/**
 * CV Builder V2 mobile PDF adapter.
 *
 * Adapted from the established builder-mobile-engine.js PDF subsystem.
 * V2 deliberately reuses its html2canvas -> jsPDF pipeline, but stages each
 * canonical semantic page independently. The legacy mobile preview scaler is
 * intentionally not imported into V2.
 */
const A4 = Object.freeze({ width: 210, height: 297 });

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

function assertPageView(view, consumer) {
  if (!view || view.consumer !== consumer || !view.model || !Array.isArray(view.pages) ||
      view.pageCount !== view.model.pageCount || view.pages.length !== view.pageCount || view.pageCount < 1) {
    throw new Error('Export blocked: canonical semantic ' + consumer + ' page view is incomplete.');
  }
  view.pages.forEach((page, index) => {
    if (!page?.element?.cloneNode || page.index !== index + 1 || page.index !== view.model.pages[index]?.index) {
      throw new Error('Export blocked: semantic page order is invalid at page ' + (index + 1) + '.');
    }
  });
}

function collectStyles(doc) {
  const chunks = [];
  for (const sheet of Array.from(doc.styleSheets || [])) {
    try {
      chunks.push(Array.from(sheet.cssRules || []).map(rule => rule.cssText).join('\n'));
    } catch {
      if (sheet.href) chunks.push('@import url(' + JSON.stringify(sheet.href) + ');');
    }
  }
  for (const style of Array.from(doc.querySelectorAll('style'))) chunks.push(style.textContent || '');
  return chunks.join('\n');
}

function waitForImages(root, timeoutMs = 15000, signal = null) {
  return Promise.all(Array.from(root.querySelectorAll('img')).map(async image => {
    throwIfAborted(signal);
    if (!image.complete) {
      await new Promise((resolve, reject) => {
        let settled = false;
        const finish = error => {
          if (settled) return;
          settled = true;
          globalThis.clearTimeout(timer);
          image.removeEventListener('load', onLoad);
          image.removeEventListener('error', onError);
          signal?.removeEventListener('abort', onAbort);
          if (error) reject(error);
          else resolve();
        };
        const onLoad = () => finish();
        const onError = () => finish();
        const onAbort = () => finish(createAbortError());
        const timer = globalThis.setTimeout(() => finish(new Error('An image timed out while preparing the PDF export.')), timeoutMs);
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
        // naturalWidth validation below reports a stable export error.
      }
    }
    throwIfAborted(signal);
    if (!image.complete || image.naturalWidth === 0) {
      throw new Error('An image could not be prepared for PDF export.');
    }
  }));
}

function makeFilename(name) {
  const safe = String(name || 'Candidate').trim().replace(/[<>:"/\\|?*]/g, '').replace(/\s+/g, '_') || 'Candidate';
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  return 'CV_' + safe + '_' + stamp + '_by-eStudent.pk.pdf';
}

export async function generateV2MobilePdf(view, options = {}) {
  throwIfAborted(options.signal);
  assertPageView(view, 'pdf');
  const html2canvas = options.html2canvas || globalThis.html2canvas;
  const JsPdf = options.jsPDF || globalThis.jspdf?.jsPDF;
  if (typeof html2canvas !== 'function' || typeof JsPdf !== 'function') {
    throw new Error('Mobile PDF dependencies are unavailable. html2canvas and jsPDF must be loaded before export.');
  }
  const doc = options.document || globalThis.document;
  if (!doc?.body) throw new Error('A browser document is required for mobile PDF export.');
  const staging = doc.createElement('div');
  staging.setAttribute('data-v2-mobile-pdf-staging', 'true');
  Object.assign(staging.style, {
    position: 'fixed', left: '-100000px', top: '0', width: '793.7008px',
    background: '#fff', pointerEvents: 'none', zIndex: '-1', overflow: 'visible'
  });
  const style = doc.createElement('style');
  style.textContent = collectStyles(doc) + '\n' +
    '[data-v2-mobile-pdf-page]{box-sizing:border-box!important;width:793.7008px!important;height:1122.5197px!important;min-height:1122.5197px!important;max-height:1122.5197px!important;overflow:hidden!important;position:relative!important;transform:none!important;margin:0!important;break-after:page!important;background:#fff!important;}';
  staging.appendChild(style);
  doc.body.appendChild(staging);
  let pdf = null;
  const canvases = [];
  try {
    if (doc.fonts?.ready) await awaitWithAbort(doc.fonts.ready, options.signal);
    for (let index = 0; index < view.pages.length; index += 1) {
      const page = view.pages[index].element.cloneNode(true);
      page.setAttribute('data-v2-mobile-pdf-page', String(index + 1));
      page.hidden = false;
      page.querySelectorAll('[contenteditable]').forEach(node => node.removeAttribute('contenteditable'));
      page.querySelectorAll('[data-v2-preview-edit],[data-v2-preview-target]').forEach(node => {
        node.removeAttribute('data-v2-preview-edit');
        node.removeAttribute('data-v2-preview-target');
      });
      staging.appendChild(page);
      await waitForImages(page, Number(options.assetTimeoutMs) > 0 ? Number(options.assetTimeoutMs) : 15000, options.signal);
      await awaitWithAbort(new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))), options.signal);
      throwIfAborted(options.signal);
      const canvas = await awaitWithAbort(html2canvas(page, {
        scale: Math.min(2, Math.max(1, Number(globalThis.devicePixelRatio) || 1)),
        backgroundColor: '#ffffff', useCORS: true, allowTaint: false,
        logging: false, imageTimeout: 15000, width: page.scrollWidth,
        height: page.scrollHeight, windowWidth: page.scrollWidth,
        windowHeight: page.scrollHeight, scrollX: 0, scrollY: 0
      }), options.signal);
      if (!canvas || !canvas.width || !canvas.height) throw new Error('Canvas capture failed for page ' + (index + 1) + '.');
      canvases.push(canvas);
      if (!pdf) pdf = new JsPdf({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
      else pdf.addPage('a4', 'portrait');
      throwIfAborted(options.signal);
      const image = canvas.toDataURL('image/jpeg', 0.96);
      pdf.addImage(image, 'JPEG', 0, 0, A4.width, A4.height, undefined, 'FAST');
      staging.removeChild(page);
    }
    const blob = pdf.output('blob');
    if (!(blob instanceof Blob) || blob.size < 100 || blob.type !== 'application/pdf') {
      throw new Error('Generated PDF failed binary integrity validation.');
    }
    throwIfAborted(options.signal);
    const filename = makeFilename(options.candidateName || view.model.candidateName);
    pdf.save(filename);
    return Object.freeze({ status: 'generated', engine: 'v2-mobile-pdf', pageCount: view.pageCount, filename, size: blob.size, mimeType: blob.type });
  } finally {
    canvases.forEach(canvas => { canvas.width = 1; canvas.height = 1; });
    staging.remove();
  }
}
