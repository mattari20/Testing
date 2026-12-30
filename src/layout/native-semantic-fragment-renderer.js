export const NATIVE_SEMANTIC_FRAGMENT_RENDERER_VERSION = '1.1.0';

function nodeAtPath(root, path) {
  if (!Array.isArray(path) || path.some(index => !Number.isInteger(index) || index < 0)) return null;
  return path.reduce((node, index) => node?.childNodes?.[index] || null, root);
}
function pageFragments(page) { return (page?.columns || []).flatMap(column => column.fragments || []); }
function ancestorOf(ancestor, node) { return ancestor !== node && ancestor.contains?.(node); }

function appendPageDecorations(sheet, pageModel, pageCount, documentRef) {
  const border = pageModel?.border;
  if (border?.supported === true && Number.isFinite(Number(border.width)) && Number(border.width) > 0) {
    const frame = documentRef.createElement('div');
    frame.setAttribute('data-v2-semantic-page-border', 'true');
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = 'position:absolute;inset:0;box-sizing:border-box;border:' +
      Number(border.width) + 'px solid currentColor;pointer-events:none;z-index:3;';
    if (typeof border.styleToken === 'string' && /^[A-Za-z_][A-Za-z0-9_-]*$/.test(border.styleToken)) {
      frame.classList.add(border.styleToken);
    }
    sheet.appendChild(frame);
  }

  const pageNumber = pageModel?.pageNumber;
  const placement = pageNumber?.placement;
  const validPlacement = new Set([
    'header-start', 'header-center', 'header-end',
    'footer-start', 'footer-center', 'footer-end'
  ]).has(placement);
  if (pageNumber?.visible !== true || Number(pageCount) <= 1 || !validPlacement) return;

  const number = documentRef.createElement('span');
  const index = Number(pageModel.index);
  number.setAttribute('data-v2-semantic-page-number', String(index));
  number.setAttribute('aria-label', 'Page ' + index + ' of ' + pageCount);
  number.textContent = String(index);
  number.style.cssText = 'position:absolute;z-index:4;display:block;box-sizing:border-box;' +
    'font:inherit;font-size:9pt;line-height:1.2;white-space:nowrap;pointer-events:none;';
  const side = placement.endsWith('-start') ? 'left' : placement.endsWith('-end') ? 'right' : 'center';
  const isHeader = placement.startsWith('header-');
  const regionHeight = Number(isHeader ? pageModel.header?.height : pageModel.footer?.height) || 0;
  const reserved = Number(isHeader ? pageModel.geometry?.margins?.top : pageModel.geometry?.margins?.bottom) || 0;
  const offset = Math.max(4, reserved - regionHeight);
  if (isHeader) number.style.top = offset + 'px';
  else number.style.bottom = offset + 'px';
  if (side === 'left') number.style.left = '16px';
  else if (side === 'right') number.style.right = '16px';
  else {
    number.style.left = '50%';
    number.style.transform = 'translateX(-50%)';
  }
  sheet.appendChild(number);
}

function normalizePageGeometry(page) {
  const geometry = page?.geometry || {};
  const margins = geometry.margins || {};
  const width = Number(geometry.width || 793.7008);
  const height = Number(geometry.height || 1122.5197);
  const top = Number(margins.top ?? 48);
  const right = Number(margins.right ?? 48);
  const bottom = Number(margins.bottom ?? 48);
  const left = Number(margins.left ?? 48);
  if (![width, height, top, right, bottom, left].every(Number.isFinite) ||
      width <= left + right || height <= top + bottom) return null;
  return { width, height, margins: { top, right, bottom, left } };
}

/**
 * Compose native template pages without changing the template's horizontal
 * geometry. Each complete semantic block is visually translated from its
 * measured source Y to its canonical page-local flow position. CSS translate
 * is used rather than top/margin so native layout flow is not compounded.
 */
export function composeNativeSemanticPageFragments(model, renderedRoot, documentRef = renderedRoot?.ownerDocument) {
  if (!model || model.status !== 'ready' || !Array.isArray(model.pages) ||
      model.pageCount !== model.pages.length || !model.pageCount) {
    throw new TypeError('A ready canonical semantic page model is required.');
  }
  if (!renderedRoot?.cloneNode || !documentRef?.createElement) {
    throw new TypeError('A rendered native template root and browser document are required.');
  }

  const sources = new Map();
  for (const page of model.pages) {
    for (const column of page.columns || []) {
      for (const fragment of column.fragments || []) {
        const source = fragment.source;
        if (!source?.id || !Array.isArray(source.sourcePath)) {
          return Object.freeze({ status: 'fallback-required', pages: Object.freeze([]),
            diagnostics: Object.freeze([{ code: 'NATIVE_SOURCE_PATH_MISSING', severity: 'warning', blockId: fragment.blockId }]) });
        }
        if (!source.geometry || !Number.isFinite(Number(source.geometry.y)) || !Number.isFinite(Number(source.height))) {
          return Object.freeze({ status: 'fallback-required', pages: Object.freeze([]),
            diagnostics: Object.freeze([{ code: 'NATIVE_SOURCE_GEOMETRY_MISSING', severity: 'warning', blockId: fragment.blockId }]) });
        }
        sources.set(fragment.blockId, source);
        const sourceStart = Number(fragment.sourceStart) || 0;
        const sourceEnd = Number(fragment.sourceEnd);
        const sourceHeight = Number(source.height);
        if (!Number.isFinite(sourceStart) || !Number.isFinite(sourceEnd) ||
            sourceStart < -0.01 || sourceEnd <= sourceStart ||
            sourceEnd > sourceHeight + 0.75 ||
            Math.abs((sourceEnd - sourceStart) - Number(fragment.height)) > 0.75) {
          return Object.freeze({ status: 'fallback-required', pages: Object.freeze([]),
            diagnostics: Object.freeze([{ code: 'INVALID_NATIVE_FRAGMENT_RANGE', severity: 'warning',
              blockId: fragment.blockId,
              message: 'A semantic fragment has an invalid or inconsistent source range; native content was not clipped.' }]) });
        }
      }
    }
  }

  const pages = model.pages.map(pageModel => {
    const geometry = normalizePageGeometry(pageModel);
    if (!geometry) return null;
    const clone = renderedRoot.cloneNode(true);
    const selected = pageModel.columns || [];
    const selectedIds = new Set(selected.flatMap(column => (column.fragments || []).map(fragment => fragment.blockId)));
    const selectedNodes = new Set();
    const candidates = [];

    for (const [id, source] of sources) {
      const node = nodeAtPath(clone, source.sourcePath);
      if (!node) return null;
      candidates.push({ id, node, source });
      if (selectedIds.has(id)) selectedNodes.add(node);
    }

    candidates.sort((a, b) => ancestorOf(a.node, b.node) ? 1 : ancestorOf(b.node, a.node) ? -1 : 0);
    for (const { id, node } of candidates) {
      if (selectedIds.has(id)) continue;
      if (![...selectedNodes].some(selectedNode => ancestorOf(node, selectedNode))) node.remove();
    }

    const pageContentIds = [];
    for (const column of selected) {
      let flowY = geometry.margins.top;
      for (const fragment of column.fragments || []) {
        const candidate = candidates.find(item => item.id === fragment.blockId);
        if (!candidate) return null;
        const sourceY = Number(candidate.source.geometry.y);
        const sourceStart = Math.max(0, Number(fragment.sourceStart) || 0);
        const sourceEnd = Math.min(Number(candidate.source.height), Number(fragment.sourceEnd));
        const fragmentHeight = sourceEnd - sourceStart;
        if (!(fragmentHeight > 0) || !Number.isFinite(sourceY)) return null;

        // The page model stores source-relative ranges. Clip the original
        // native block to that range, then translate the visible slice into
        // its canonical page-local position. Each page owns an independent
        // template clone, so the same source block can safely continue on
        // another page without sharing DOM state.
        const deltaY = flowY - (sourceY + sourceStart);
        candidate.node.style.setProperty('translate', '0px ' + deltaY.toFixed(2) + 'px', 'important');
        candidate.node.style.setProperty('clip-path',
          'inset(' + sourceStart.toFixed(2) + 'px 0px ' +
          Math.max(0, Number(candidate.source.height) - sourceEnd).toFixed(2) + 'px 0px)', 'important');
        candidate.node.style.setProperty('overflow', 'hidden', 'important');
        candidate.node.setAttribute('data-v2-semantic-flow-y', flowY.toFixed(2));
        candidate.node.setAttribute('data-v2-semantic-fragment-range',
          sourceStart.toFixed(2) + ':' + sourceEnd.toFixed(2));
        flowY += fragmentHeight;
        pageContentIds.push(fragment.blockId);
      }
    }

    const sheet = documentRef.createElement('div');
    sheet.className = 'v2-semantic-page-sheet';
    sheet.setAttribute('data-v2-semantic-page', String(pageModel.index));
    sheet.style.cssText = 'position:relative;display:block;flex:0 0 auto;box-sizing:border-box;width:' + geometry.width + 'px;height:' + geometry.height + 'px;min-height:' + geometry.height + 'px;overflow:hidden;transform-origin:top center;break-after:page;page-break-after:always;background:#fff;';
    clone.setAttribute('data-v2-semantic-page-content', String(pageModel.index));
    clone.style.setProperty('min-height', '0', 'important');
    sheet.appendChild(clone);
    appendPageDecorations(sheet, pageModel, model.pageCount, documentRef);
    return Object.freeze({ index: pageModel.index, element: sheet, sourceBlockIds: Object.freeze(pageContentIds) });
  });

  if (pages.some(page => !page)) {
    return Object.freeze({ status: 'fallback-required', pages: Object.freeze([]),
      diagnostics: Object.freeze([{ code: 'NATIVE_SOURCE_NODE_OR_GEOMETRY_NOT_FOUND', severity: 'warning',
        message: 'A source node or valid page geometry could not be resolved in the native template clone.' }]) });
  }
  return Object.freeze({ status: 'ready', pages: Object.freeze(pages), diagnostics: Object.freeze([]) });
}
