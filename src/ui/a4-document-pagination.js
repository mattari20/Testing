export const A4_DOCUMENT_PAGINATION_VERSION = '1.0.0';

export const A4_PAGE_WIDTH_PX = 793.7008;
export const A4_PAGE_HEIGHT_PX = 1122.5197;
// Reserve vertical print-safe space on every sheet while preserving the
// template's own horizontal layout and column geometry.
export const A4_PAGE_VERTICAL_MARGIN_MM = 12;
export const A4_PAGE_VERTICAL_MARGIN_PX = A4_PAGE_HEIGHT_PX * A4_PAGE_VERTICAL_MARGIN_MM / 297;
export const A4_PAGE_CONTENT_HEIGHT_PX = A4_PAGE_HEIGHT_PX - (A4_PAGE_VERTICAL_MARGIN_PX * 2);

function normalizeDocumentRoot(root) {
  root.style.setProperty('height', 'auto', 'important');
  root.style.setProperty('min-height', '297mm', 'important');
  root.style.setProperty('max-height', 'none', 'important');
  root.style.setProperty('overflow', 'visible', 'important');
  root.style.setProperty('transform', 'none', 'important');
  root.style.setProperty('margin', '0', 'important');

  // Native templates commonly use a 100%-height content wrapper inside a
  // fixed A4 root. Once the root becomes a flowing document, those wrappers
  // must also become content-sized. Absolutely positioned decoration layers
  // are intentionally left alone so page backgrounds continue to render.
  for (const element of root.querySelectorAll('*')) {
    const view = root.ownerDocument.defaultView;
    const style = view?.getComputedStyle?.(element);
    if (!style || style.position === 'absolute' || style.position === 'fixed') continue;
    if (style.height === '100%' || style.height === '297mm' || (Math.abs(Number.parseFloat(style.height) - A4_PAGE_HEIGHT_PX) <= 4)) {
      element.style.setProperty('height', 'auto', 'important');
    }
    if (element.scrollHeight > element.clientHeight + 2 && (style.overflowY !== 'visible' || style.overflowX !== 'visible')) {
      element.style.setProperty('overflow', 'visible', 'important');
    }
    element.style.setProperty('max-height', 'none', 'important');
  }
}

function measureDocumentHeight(root) {
  const rootRect = root.getBoundingClientRect();
  let bottom = Math.max(Number(root.scrollHeight) || 0, Number(rootRect.height) || 0);
  // scrollHeight omits some absolutely positioned descendants. Include their
  // rendered bottom edge so overflowing native template content is paginated.
  for (const element of root.querySelectorAll('*')) {
    const style = root.ownerDocument.defaultView?.getComputedStyle?.(element);
    if (!style || style.position === 'fixed') continue;
    const rect = element.getBoundingClientRect();
    if (Number.isFinite(rect.bottom)) bottom = Math.max(bottom, rect.bottom - rootRect.top);
  }
  return Math.ceil(bottom);
}

function measurementRootForSections(renderedRoot, documentRef) {
  const host = documentRef.createElement('div');
  host.style.cssText = 'position:absolute;left:-100000px;top:0;width:210mm;visibility:hidden;pointer-events:none;overflow:visible;';
  const clone = renderedRoot.cloneNode(true);
  normalizeDocumentRoot(clone);
  host.appendChild(clone);
  documentRef.body.appendChild(host);
  return clone;
}

function getVisualBottom(element, rootRect) {
  let bottom = element.getBoundingClientRect().bottom - rootRect.top;
  // Some templates use nested wrappers whose own box does not grow with
  // overflowing or absolutely positioned children. Include every rendered
  // descendant so a section's measured range covers its actual visible ink.
  for (const child of element.querySelectorAll('*')) {
    if (child.hidden || child.getAttribute('aria-hidden') === 'true') continue;
    const rect = child.getBoundingClientRect();
    if (Number.isFinite(rect.bottom)) bottom = Math.max(bottom, rect.bottom - rootRect.top);
  }
  return bottom;
}

function measureSectionRanges(root) {
  const rootRect = root.getBoundingClientRect();
  const ranges = [];
  // Native headings and generated custom-section wrappers are both
  // keep-together units. A custom wrapper includes its heading and all fields.
  const markers = [...root.querySelectorAll('[data-v2-section], [data-v2-custom-section-id]')];
  for (const marker of markers) {
    if (marker.hidden || marker.getAttribute('aria-hidden') === 'true') continue;
    const markerRect = marker.getBoundingClientRect();
    const start = markerRect.top - rootRect.top;
    let end = getVisualBottom(marker, rootRect);
    if (marker.hasAttribute('data-v2-custom-section-id')) {
      if (Number.isFinite(start) && Number.isFinite(end) && end > start) {
        ranges.push({ start: Math.max(0, start), end: Math.max(0, end) });
      }
      continue;
    }
    let sibling = marker.nextElementSibling;
    while (sibling && !sibling.hasAttribute('data-v2-section') && !sibling.hasAttribute('data-v2-custom-section-id')) {
      if (!sibling.hidden && sibling.getAttribute('aria-hidden') !== 'true') {
        end = Math.max(end, getVisualBottom(sibling, rootRect));
      }
      sibling = sibling.nextElementSibling;
    }
    if (Number.isFinite(start) && Number.isFinite(end) && end > start) {
      ranges.push({ start: Math.max(0, start), end: Math.max(0, end) });
    }
  }
  return ranges.sort((a, b) => a.start - b.start || a.end - b.end);
}

function createSectionAwarePageOffsets(measuredHeight, contentHeight, ranges) {
  const offsets = [0];
  let guard = 0;

  while (guard++ < 500) {
    const offset = offsets[offsets.length - 1];
    const target = offset + contentHeight;
    if (target >= measuredHeight - 1) break;

    // A boundary is unsafe whenever it intersects a section that can fit on
    // one page. Consider every section in both columns and custom placements.
    // Choose the earliest start among all crossing sections so one shared A4
    // page boundary cannot split a section in either column.
    const crossings = ranges
      .filter(range =>
        Number.isFinite(range.start) &&
        Number.isFinite(range.end) &&
        range.end > target + 1 &&
        range.start < target - 1 &&
        range.end - range.start <= contentHeight
      )
      .sort((a, b) => a.start - b.start);

    if (!crossings.length) {
      offsets.push(target);
      continue;
    }

    const earliest = crossings[0].start;
    if (earliest > offset + 1) {
      offsets.push(earliest);
      continue;
    }

    // A previous page boundary was already placed inside this section. Move
    // that boundary back to the section start and recalculate from there.
    // This backtracking is essential when a prior section-driven break and a
    // later section in the other column interact.
    if (offsets.length > 1 && earliest > offsets[offsets.length - 2] + 1) {
      offsets[offsets.length - 1] = earliest;
      continue;
    }

    // Defensive fallback for malformed/overlapping ranges: keep progress and
    // allow genuinely oversized or unresolvable overlapping content to flow.
    offsets.push(target);
  }

  if (guard >= 500) throw new Error('A4 pagination exceeded its page-boundary safety limit.');
  return offsets;
}

function makePage(documentRef, sourceRoot, pageNumber, pageHeight, contentHeight, verticalMargin, pageOffset) {
  const page = documentRef.createElement('div');
  page.className = 'v2-preview-page v2-a4-page-slice';
  page.dataset.pageNumber = String(pageNumber);
  page.dataset.v2PreviewPage = 'true';
  page.dataset.v2PageNumber = String(pageNumber);
  page.dataset.v2PaginationMode = 'document-slice';
  page.style.cssText = [
    'position:relative','display:block','flex:0 0 auto','box-sizing:border-box',
    'width:210mm','height:297mm','min-height:297mm','max-height:297mm',
    'overflow:hidden','contain:paint','break-inside:avoid','page-break-inside:avoid','margin:0 auto','padding:0','background:#fff'
  ].join(';');

  // Clip document content inside a dedicated vertical content area. Clipping
  // at the outer page edge would allow continuation pixels into the top margin.
  const contentViewport = documentRef.createElement('div');
  contentViewport.className = 'v2-a4-page-content-viewport';
  contentViewport.style.cssText = [
    'position:absolute','left:0','right:0',
    'top:' + verticalMargin + 'px',
    'height:' + contentHeight + 'px',
    'overflow:hidden','contain:paint'
  ].join(';');

  const slice = sourceRoot.cloneNode(true);
  slice.dataset.v2PaginationSource = 'true';
  slice.style.setProperty('position', 'absolute', 'important');
  slice.style.setProperty('left', '0', 'important');
  slice.style.setProperty('top', (-pageOffset) + 'px', 'important');
  slice.style.setProperty('width', '210mm', 'important');
  slice.style.setProperty('height', 'auto', 'important');
  slice.style.setProperty('min-height', '297mm', 'important');
  slice.style.setProperty('overflow', 'visible', 'important');
  slice.style.setProperty('margin', '0', 'important');
  slice.style.setProperty('transform', 'none', 'important');
  normalizeDocumentRoot(slice);
  contentViewport.appendChild(slice);
  page.appendChild(contentViewport);
  return page;
}

export function createA4DocumentPagination(documentRef, renderedRoot, options = {}) {
  if (!documentRef?.createElement) throw new Error('A browser document is required.');
  if (!renderedRoot) throw new Error('A rendered CV root is required.');
  const width = Number(options.width) > 0 ? Number(options.width) : A4_PAGE_WIDTH_PX;
  const height = Number(options.height) > 0 ? Number(options.height) : A4_PAGE_HEIGHT_PX;
  const measurementHost = documentRef.createElement('div');
  measurementHost.dataset.v2PaginationMeasure = 'true';
  measurementHost.style.cssText = 'position:absolute;left:-100000px;top:0;width:210mm;visibility:hidden;pointer-events:none;overflow:visible;';
  const measurementRoot = renderedRoot.cloneNode(true);
  normalizeDocumentRoot(measurementRoot);
  measurementHost.appendChild(measurementRoot);
  documentRef.body.appendChild(measurementHost);

  const measuredHeight = Math.max(height, measureDocumentHeight(measurementRoot));
  measurementHost.remove();

  const verticalMargin = height * A4_PAGE_VERTICAL_MARGIN_MM / 297;
  const contentHeight = height - (verticalMargin * 2);
  const sectionHost = measurementRootForSections(renderedRoot, documentRef);
  const sectionRanges = measureSectionRanges(sectionHost);
  sectionHost.parentElement?.remove();
  const pageOffsets = createSectionAwarePageOffsets(measuredHeight, contentHeight, sectionRanges);
  const pageCount = pageOffsets.length;
  const pages = pageOffsets.map((pageOffset, index) => {
    const nextOffset = pageOffsets[index + 1];
    const pageContentHeight = nextOffset == null ? contentHeight : Math.min(contentHeight, nextOffset - pageOffset);
    return makePage(documentRef, renderedRoot, index + 1, height, pageContentHeight, verticalMargin, pageOffset);
  });
  return Object.freeze({
    version: A4_DOCUMENT_PAGINATION_VERSION,
    pageCount,
    width,
    height,
    measuredHeight,
    verticalMargin,
    contentHeight,
    pages: Object.freeze(pages)
  });
}

export function mountA4DocumentPages(container, pagination, currentPage = 1) {
  if (!container) throw new Error('A preview container is required.');
  const pages = Array.isArray(pagination?.pages) ? pagination.pages : [];
  const selected = pages.length ? Math.min(Math.max(Number(currentPage) || 1, 1), pages.length) : 0;
  container.replaceChildren(...pages);
  pages.forEach((page, index) => {
    page.hidden = false;
    page.setAttribute('data-page-active', String(index + 1 === selected));
  });
  return Object.freeze({ pageCount: pages.length, currentPage: selected, pages });
}

export function selectA4DocumentPage(container, pageNumber) {
  if (!container) throw new Error('A preview container is required.');
  const pages = [...container.querySelectorAll('[data-page-number]')];
  const currentPage = pages.length ? Math.min(Math.max(Number(pageNumber) || 1, 1), pages.length) : 0;
  pages.forEach((page, index) => {
    const active = index + 1 === currentPage;
    page.hidden = false;
    page.setAttribute('data-page-active', String(active));
  });
  return Object.freeze({ pageCount: pages.length, currentPage });
}
