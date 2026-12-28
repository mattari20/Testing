/**
 * CV Builder V2 — semantic page layout core.
 *
 * Pure layout planner. It does not read or mutate the DOM and does not own
 * template rendering, font loading, measurement, preview scaling, or export.
 * Browser adapters supply measured semantic blocks; preview/export adapters
 * consume the same immutable page model.
 */
export const SEMANTIC_PAGE_ENGINE_VERSION = '0.1.0';

const EPSILON = 0.01;
const finitePositive = value => Number.isFinite(Number(value)) && Number(value) > 0;

function normalizePageGeometry(page = {}) {
  const width = Number(page.width ?? 793.7008);
  const height = Number(page.height ?? 1122.5197);
  const margin = typeof page.margins === 'number'
    ? { top: page.margins, right: page.margins, bottom: page.margins, left: page.margins }
    : { top: 48, right: 48, bottom: 48, left: 48, ...(page.margins || {}) };
  for (const [key, value] of Object.entries({ width, height, ...margin })) {
    if (!finitePositive(value)) throw new TypeError('Page ' + key + ' must be a positive finite number.');
  }
  if (margin.left + margin.right >= width || margin.top + margin.bottom >= height) {
    throw new RangeError('Page margins must leave a positive content area.');
  }
  return Object.freeze({
    width, height, margins: Object.freeze(margin),
    contentWidth: width - margin.left - margin.right,
    contentHeight: height - margin.top - margin.bottom
  });
}

function normalizePage(page = {}) {
  const firstPage = normalizePageGeometry(page);
  const continuationPage = page.continuationMargins == null
    ? firstPage
    : normalizePageGeometry({ ...page, margins: page.continuationMargins });
  return Object.freeze({ ...firstPage, continuationPage });
}

function normalizeBlocks(input) {
  if (!Array.isArray(input)) throw new TypeError('Semantic page layout requires a blocks array.');
  const ids = new Set();
  return input.map((block, index) => {
    if (!block || typeof block !== 'object') throw new TypeError('Block at index ' + index + ' must be an object.');
    const id = String(block.id ?? '').trim();
    if (!id) throw new TypeError('Every semantic block requires a stable id.');
    if (ids.has(id)) throw new Error('Duplicate semantic block id: ' + id);
    ids.add(id);
    const height = Number(block.height);
    if (!finitePositive(height)) throw new TypeError('Block ' + id + ' requires a positive measured height.');
    const splitPoints = [...new Set((Array.isArray(block.splitPoints) ? block.splitPoints : [])
      .map(Number).filter(value => Number.isFinite(value) && value > EPSILON && value < height - EPSILON))]
      .sort((a, b) => a - b);
    return Object.freeze({
      id,
      type: String(block.type || 'content'),
      sectionId: block.sectionId == null ? null : String(block.sectionId),
      height,
      keepTogether: block.keepTogether !== false,
      keepWithNext: block.keepWithNext === true,
      splittable: block.splittable === true,
      splitPoints: Object.freeze(splitPoints),
      metadata: block.metadata && typeof block.metadata === 'object' ? Object.freeze({ ...block.metadata }) : Object.freeze({})
    });
  });
}

function makePage(index, config) {
  return {
    index,
    width: config.width,
    height: config.height,
    contentWidth: config.contentWidth,
    contentHeight: config.contentHeight,
    margins: config.margins,
    usedHeight: 0,
    fragments: []
  };
}

export function createSemanticPageLayout(input = {}) {
  const config = normalizePage(input.page);
  const blocks = normalizeBlocks(input.blocks);
  const pages = [makePage(1, config)];
  const diagnostics = [];
  let current = pages[0];

  const nextPage = () => {
    const nextIndex = pages.length + 1;
    current = makePage(nextIndex, nextIndex === 1 ? config : config.continuationPage);
    pages.push(current);
  };
  const place = (block, start, end, continuedFromPrevious = false, continuesOnNext = false) => {
    const height = end - start;
    current.fragments.push(Object.freeze({
      blockId: block.id,
      type: block.type,
      sectionId: block.sectionId,
      sourceStart: start,
      sourceEnd: end,
      height,
      continuedFromPrevious,
      continuesOnNext,
      metadata: block.metadata
    }));
    current.usedHeight += height;
  };

  for (let index = 0; index < blocks.length; index += 1) {
    const block = blocks[index];
    const next = blocks[index + 1];
    const remaining = current.contentHeight - current.usedHeight;
    const keepPairHeight = block.height + (block.keepWithNext && next ? next.height : 0);
    const mustMovePair = block.keepWithNext && next && keepPairHeight <= current.contentHeight + EPSILON && keepPairHeight > remaining + EPSILON;

    if (mustMovePair && current.fragments.length) nextPage();
    const pageCapacity = current.contentHeight;
    const oversized = block.height > pageCapacity + EPSILON;

    if (!oversized) {
      if (block.height > pageCapacity - current.usedHeight + EPSILON && current.fragments.length) nextPage();
      place(block, 0, block.height);
      continue;
    }

    // Oversized content is never silently discarded. Split only at declared
    // semantic boundaries. If none can satisfy a page, preserve the block as
    // an explicit overflow and return a diagnostic for the adapter/UI.
    if (!block.splittable || block.splitPoints.length === 0) {
      if (current.fragments.length) nextPage();
      place(block, 0, block.height, false, false);
      diagnostics.push(Object.freeze({
        code: 'UNSPLITTABLE_BLOCK_EXCEEDS_PAGE',
        severity: 'warning',
        blockId: block.id,
        measuredHeight: block.height,
        availableHeight: pageCapacity,
        message: 'This semantic block is taller than the usable page area and has no approved split boundary.'
      }));
      continue;
    }

    let sourceOffset = 0;
    let continuation = false;
    while (sourceOffset < block.height - EPSILON) {
      const available = current.contentHeight - current.usedHeight;
      if (available <= EPSILON) nextPage();
      const capacity = current.contentHeight - current.usedHeight;
      const remainingPoints = block.splitPoints.filter(point => point > sourceOffset + EPSILON);
      const absoluteCandidates = remainingPoints.filter(point => point - sourceOffset <= capacity + EPSILON);
      // Prefer completing the block when its entire tail fits. Otherwise an
      // earlier declared split point can create an unnecessary extra page.
      let end = block.height - sourceOffset <= capacity + EPSILON
        ? block.height
        : (absoluteCandidates.length ? absoluteCandidates[absoluteCandidates.length - 1] : null);
      if (end == null) {
        // No declared split fits. Do not invent a text split or clip content.
        if (current.fragments.length) {
          nextPage();
          continue;
        }
        diagnostics.push(Object.freeze({
          code: 'NO_VALID_SPLIT_BOUNDARY',
          severity: 'warning',
          blockId: block.id,
          sourceOffset,
          availableHeight: capacity,
          message: 'No approved split boundary fits the current page; content was preserved as an overflow fragment.'
        }));
        end = block.height;
      }
      const continues = end < block.height - EPSILON;
      place(block, sourceOffset, end, continuation, continues);
      sourceOffset = end;
      continuation = true;
      if (continues) nextPage();
    }
  }

  const compactPages = pages.filter((page, index) => page.fragments.length || index === 0).map(page => Object.freeze({
    ...page,
    fragments: Object.freeze(page.fragments),
    usedHeight: Number(page.usedHeight.toFixed(3)),
    remainingHeight: Number((page.contentHeight - page.usedHeight).toFixed(3)),
    hasOverflow: page.usedHeight > page.contentHeight + EPSILON
  }));
  return Object.freeze({
    version: SEMANTIC_PAGE_ENGINE_VERSION,
    page: config,
    pageCount: compactPages.length,
    pages: Object.freeze(compactPages),
    diagnostics: Object.freeze(diagnostics),
    sourceBlockCount: blocks.length
  });
}
