import { createSemanticPageLayout } from './semantic-page-engine.js';
/**
 * CV Builder V2 — template-aware page furniture and decoration contract.
 * Missing declarations are deliberately treated as unsupported.
 */
export const TEMPLATE_PAGE_DECORATION_CONTRACT_VERSION = '1.0.0';

const positiveOrZero = value => Number.isFinite(Number(value)) && Number(value) >= 0;
const placementValues = new Set(['header-start','header-center','header-end','footer-start','footer-center','footer-end']);

function normalizeRegion(region, name) {
  const source = region && typeof region === 'object' ? region : {};
  const supported = source.supported === true;
  if (supported && (!Number.isFinite(Number(source.height)) || Number(source.height) <= 0)) {
    throw new TypeError('A supported template ' + name + ' requires a positive measured height.');
  }
  const height = supported ? Number(source.height) : 0;
  return Object.freeze({
    supported,
    height,
    repeatOnContinuation: supported && source.repeatOnContinuation === true,
    firstPageOnly: supported && source.firstPageOnly === true
  });
}

export function normalizeTemplatePageDecorations(capabilities = {}) {
  const source = capabilities?.pageDecorations && typeof capabilities.pageDecorations === 'object'
    ? capabilities.pageDecorations : {};
  const numberSource = source.pageNumbers && typeof source.pageNumbers === 'object' ? source.pageNumbers : {};
  const borderSource = source.border && typeof source.border === 'object' ? source.border : {};
  const pageNumbersSupported = numberSource.supported === true;
  const borderSupported = borderSource.supported === true;
  const placement = placementValues.has(numberSource.placement) ? numberSource.placement : null;
  if (pageNumbersSupported && !placement) {
    throw new TypeError('A template that supports page numbers must declare a valid placement.');
  }
  if (borderSupported && (!Number.isFinite(Number(borderSource.width)) || Number(borderSource.width) <= 0)) {
    throw new TypeError('A template that supports page borders must declare a positive border width.');
  }
  const borderWidth = borderSupported ? Number(borderSource.width) : 0;
  return Object.freeze({
    version: TEMPLATE_PAGE_DECORATION_CONTRACT_VERSION,
    pageNumbers: Object.freeze({
      supported: pageNumbersSupported,
      showOnlyWhenMultiplePages: pageNumbersSupported && numberSource.showOnlyWhenMultiplePages !== false,
      placement: pageNumbersSupported ? placement : null,
      styleToken: pageNumbersSupported && typeof numberSource.styleToken === 'string' ? numberSource.styleToken : null
    }),
    border: Object.freeze({
      supported: borderSupported,
      width: borderSupported ? borderWidth : 0,
      styleToken: borderSupported && typeof borderSource.styleToken === 'string' ? borderSource.styleToken : null
    }),
    header: normalizeRegion(source.header, 'header'),
    footer: normalizeRegion(source.footer, 'footer')
  });
}

/**
 * Computes usable page geometry using template-declared and browser-measured
 * header/footer regions. Unsupported or undeclared regions reserve no space.
 */
export function shouldRenderTemplatePageNumber(decorations, pageCount) {
  const normalized = decorations?.version === TEMPLATE_PAGE_DECORATION_CONTRACT_VERSION
    ? decorations : normalizeTemplatePageDecorations(decorations);
  return normalized.pageNumbers.supported &&
    (!normalized.pageNumbers.showOnlyWhenMultiplePages || Number(pageCount) > 1);
}

export function resolveTemplatePageGeometry({ page = {}, capabilities = {}, pageIndex = 1 } = {}) {
  const decorations = normalizeTemplatePageDecorations(capabilities);
  const baseMargins = typeof page.margins === 'number'
    ? { top: page.margins, right: page.margins, bottom: page.margins, left: page.margins }
    : { top: 48, right: 48, bottom: 48, left: 48, ...(page.margins || {}) };
  const useHeader = decorations.header.supported &&
    (pageIndex === 1 || decorations.header.repeatOnContinuation) &&
    !(pageIndex > 1 && decorations.header.firstPageOnly);
  const useFooter = decorations.footer.supported &&
    (pageIndex === 1 || decorations.footer.repeatOnContinuation) &&
    !(pageIndex > 1 && decorations.footer.firstPageOnly);
  const headerHeight = useHeader ? decorations.header.height : 0;
  const footerHeight = useFooter ? decorations.footer.height : 0;
  const width = Number(page.width ?? 793.7008);
  const height = Number(page.height ?? 1122.5197);
  const margins = Object.freeze({
    ...baseMargins,
    top: Number(baseMargins.top) + headerHeight,
    bottom: Number(baseMargins.bottom) + footerHeight
  });
  if (![width,height,...Object.values(margins)].every(value => Number.isFinite(value) && value >= 0) ||
      margins.left + margins.right >= width || margins.top + margins.bottom >= height) {
    throw new RangeError('Template page furniture leaves invalid or non-positive page content geometry.');
  }
  return Object.freeze({
    width, height, margins,
    header: Object.freeze({ visible: useHeader, height: headerHeight }),
    footer: Object.freeze({ visible: useFooter, height: footerHeight }),
    contentWidth: width - margins.left - margins.right,
    contentHeight: height - margins.top - margins.bottom
  });
}

/**
 * Each spatial column is paginated independently. The resulting page sequence
 * aligns columns by page index without forcing a shared vertical cursor.
 */
export function createTemplateAwareColumnLayout({ columns = [], page = {}, capabilities = {} } = {}) {
  if (!Array.isArray(columns)) throw new TypeError('Template columns must be an array.');
  const columnIds = new Set();
  const layouts = columns.map((column, index) => {
    if (!column || !Array.isArray(column.blocks)) throw new TypeError('Each column requires a blocks array.');
    const id = String(column.id || 'column-' + (index + 1));
    if (columnIds.has(id)) throw new Error('Duplicate template column id: ' + id);
    columnIds.add(id);
    const firstPageGeometry = resolveTemplatePageGeometry({ page, capabilities, pageIndex: 1 });
    const continuationGeometry = resolveTemplatePageGeometry({ page, capabilities, pageIndex: 2 });
    return {
      id,
      layout: createSemanticPageLayout({
        page: {
          width: firstPageGeometry.width,
          height: firstPageGeometry.height,
          margins: firstPageGeometry.margins,
          continuationMargins: continuationGeometry.margins
        },
        blocks: column.blocks
      })
    };
  });
  const pageCount = Math.max(1, ...layouts.map(item => item.layout.pageCount));
  const decorations = normalizeTemplatePageDecorations(capabilities);
  const pages = Array.from({ length: pageCount }, (_, pageIndex) => {
    const index = pageIndex + 1;
    const geometry = resolveTemplatePageGeometry({ page, capabilities, pageIndex: index });
    return Object.freeze({
    index,
    geometry,
    pageNumber: Object.freeze({
      visible: shouldRenderTemplatePageNumber(decorations, pageCount),
      placement: decorations.pageNumbers.placement
    }),
    border: decorations.border,
    header: geometry.header,
    footer: geometry.footer,
    columns: Object.freeze(layouts.map(item => Object.freeze({
      id: item.id,
      fragments: item.layout.pages[pageIndex]?.fragments || Object.freeze([]),
      usedHeight: item.layout.pages[pageIndex]?.usedHeight || 0,
      remainingHeight: item.layout.pages[pageIndex]?.remainingHeight ?? item.layout.page.contentHeight
    })))
  });
  });
  return Object.freeze({
    version: TEMPLATE_PAGE_DECORATION_CONTRACT_VERSION,
    pageCount,
    decorations,
    pages: Object.freeze(pages),
    columnDiagnostics: Object.freeze(layouts.flatMap(item => item.layout.diagnostics.map(diagnostic =>
      Object.freeze({ ...diagnostic, columnId: item.id }))))
  });
}
