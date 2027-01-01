/**
 * CV Builder V2 — native template semantic extraction and browser measurement.
 *
 * This adapter reads the already-rendered native template. It never changes
 * template markup or styling. Geometry is measured only after the caller has
 * awaited document.fonts.ready and image readiness.
 */
export const NATIVE_TEMPLATE_SEMANTIC_ADAPTER_VERSION = '1.0.0';

const BLOCK_SELECTOR = '[data-v2-layout-block]';
const REPEAT_SELECTOR = '[data-v2-repeat]';

function elementRect(element, rootRect) {
  const rect = element.getBoundingClientRect();
  return {
    x: rect.left - rootRect.left,
    y: rect.top - rootRect.top,
    width: rect.width,
    height: rect.height,
    right: rect.right - rootRect.left,
    bottom: rect.bottom - rootRect.top
  };
}

function visible(element, rect) {
  if (!element || !rect || rect.width <= 0 || rect.height <= 0) return false;
  const style = element.ownerDocument?.defaultView?.getComputedStyle?.(element);
  return style?.display !== 'none' && style?.visibility !== 'hidden' &&
    element.getAttribute?.('aria-hidden') !== 'true';
}

function semanticType(element) {
  const kind = element.getAttribute('data-v2-layout-kind');
  if (kind) return kind;
  const item = element.getAttribute('data-v2-item');
  if (item) return item;
  const section = element.getAttribute('data-v2-section');
  return section ? section + '-section' : 'content';
}

function sourcePathFromRoot(element, root) {
  const path = [];
  let current = element;
  while (current && current !== root) {
    const parent = current.parentNode;
    if (!parent) return null;
    path.unshift([...parent.childNodes].indexOf(current));
    current = parent;
  }
  return current === root ? Object.freeze(path) : null;
}

function stableId(element, index, prefix) {
  const explicit = element.getAttribute('data-v2-layout-block-id');
  if (explicit) return explicit;
  const section = element.getAttribute('data-v2-section') || element.getAttribute('data-v2-repeat') || prefix;
  const entry = element.getAttribute('data-v2-entry-id') || element.getAttribute('data-entry-id');
  return [section, entry || index + 1].join(':');
}

function directSplitPoints(element, height, rootRect) {
  const points = [];
  for (const child of [...(element.children || [])]) {
    const rect = elementRect(child, rootRect);
    const offset = rect.bottom - elementRect(element, rootRect).y;
    if (offset > 1 && offset < height - 1) points.push(Number(offset.toFixed(2)));
  }
  return [...new Set(points)].sort((a, b) => a - b);
}

function collectCandidates(root) {
  const candidates = [];
  const seen = new Set();
  for (const element of root.querySelectorAll(BLOCK_SELECTOR + ', ' + REPEAT_SELECTOR)) {
    if (seen.has(element)) continue;
    seen.add(element);
    candidates.push(element);
  }
  return candidates;
}

function assignColumns(blocks) {
  if (!blocks.length) return [];
  const sorted = [...blocks].sort((a, b) => a.geometry.x - b.geometry.x);
  const clusters = [];
  for (const block of sorted) {
    let cluster = clusters.find(item => Math.abs(item.center - (block.geometry.x + block.geometry.width / 2)) <=
      Math.max(24, Math.min(item.width, block.geometry.width) * 0.35));
    if (!cluster) {
      cluster = { center: block.geometry.x + block.geometry.width / 2, width: block.geometry.width, members: [] };
      clusters.push(cluster);
    }
    cluster.members.push(block);
    cluster.center = cluster.members.reduce((sum, item) => sum + item.geometry.x + item.geometry.width / 2, 0) / cluster.members.length;
    cluster.width = Math.max(...cluster.members.map(item => item.geometry.width));
  }
  clusters.sort((a, b) => a.center - b.center);
  if (clusters.length < 2) return blocks.map(block => ({ ...block, columnId: 'main' }));
  return clusters.flatMap((cluster, index) => cluster.members
    .sort((a, b) => a.geometry.y - b.geometry.y || a.sourceIndex - b.sourceIndex)
    .map(block => ({ ...block, columnId: 'column-' + (index + 1) })));
}

/**
 * Extracts measured semantic blocks from a rendered native V2 template.
 * Repeated entries are emitted independently. Blocks are grouped by spatial
 * column and ordered top-to-bottom inside each column; sourceIndex is retained
 * to support template-specific ordering decisions by later phases.
 */
export function extractNativeTemplateSemanticBlocks(root, options = {}) {
  if (!root?.querySelectorAll || !root?.getBoundingClientRect) {
    throw new TypeError('A rendered native template root is required.');
  }
  const rootRect = root.getBoundingClientRect();
  if (!(rootRect.width > 0) || !(rootRect.height > 0)) {
    throw new RangeError('The rendered native template root must have measurable dimensions.');
  }

  const blocks = [];
  const candidates = collectCandidates(root);
  const nestedOwnership = candidates.some(element => {
    if (!element.hasAttribute(BLOCK_SELECTOR.slice(1, -1))) return false;
    return candidates.some(child => child !== element &&
      element.contains?.(child) &&
      child.hasAttribute(REPEAT_SELECTOR.slice(1, -1)));
  });
  candidates.forEach((element, sourceIndex) => {
    const rect = elementRect(element, rootRect);
    if (!visible(element, rect)) return;
    const isRepeat = element.hasAttribute(REPEAT_SELECTOR.slice(1, -1));
    const height = Number(rect.height.toFixed(2));
    const type = isRepeat ? (element.getAttribute('data-v2-item') || 'repeated-entry') : semanticType(element);
    const sectionId = element.getAttribute('data-v2-section') ||
      (element.getAttribute('data-v2-repeat') || '').split(':')[0] || null;
    const splitPoints = options.allowMeasuredChildSplits === true ? directSplitPoints(element, height, rootRect) : [];
    blocks.push({
      id: stableId(element, sourceIndex, type),
      type,
      sectionId,
      height,
      keepTogether: true,
      keepWithNext: element.getAttribute('data-v2-layout-kind') === 'section-heading',
      splittable: splitPoints.length > 0,
      splitPoints,
      geometry: rect,
      sourceIndex,
      sourcePath: sourcePathFromRoot(element, root),
      metadata: Object.freeze({
        marker: isRepeat ? 'repeat' : 'layout-block',
        layoutKind: element.getAttribute('data-v2-layout-kind') || null,
        repeatBinding: element.getAttribute('data-v2-repeat') || null
      })
    });
  });

  const columns = assignColumns(blocks);
  const grouped = new Map();
  for (const block of columns) {
    if (!grouped.has(block.columnId)) grouped.set(block.columnId, []);
    grouped.get(block.columnId).push(block);
  }
  const orderedColumns = [...grouped.entries()].map(([id, items]) => Object.freeze({
    id,
    blocks: Object.freeze(items.sort((a, b) => a.geometry.y - b.geometry.y || a.sourceIndex - b.sourceIndex)
      .map(({ sourceIndex, ...block }) => Object.freeze(block)))
  }));
  return Object.freeze({
    version: NATIVE_TEMPLATE_SEMANTIC_ADAPTER_VERSION,
    templateId: root.getAttribute('data-v2-template-id') || options.templateId || null,
    geometry: Object.freeze({ width: rootRect.width, height: rootRect.height }),
    blockCount: blocks.length,
    columns: Object.freeze(orderedColumns),
    diagnostics: Object.freeze([...(nestedOwnership ? [{
      code: 'NESTED_SEMANTIC_OWNERSHIP',
      severity: 'warning',
      message: 'A layout block contains independently marked repeat entries. The model requires a template-specific ownership map before export can be considered safe.'
    }] : []), ...(blocks.length ? [] : [{
      code: 'NO_SEMANTIC_BLOCK_MARKERS',
      severity: 'warning',
      message: 'No visible native semantic block markers were found; the adapter did not guess section boundaries.'
    }])])
  });
}

/** Wait for stable font and image metrics before measuring template content. */
export async function waitForNativeTemplateAssets(root) {
  const documentRef = root?.ownerDocument;
  if (!documentRef) throw new TypeError('A rendered native template root is required.');
  if (documentRef.fonts?.ready) await documentRef.fonts.ready;
  const images = [...root.querySelectorAll('img')];
  await Promise.all(images.map(image => {
    if (image.complete) return Promise.resolve();
    if (typeof image.decode === 'function') return image.decode().catch(() => undefined);
    return new Promise(resolve => {
      image.addEventListener('load', resolve, { once: true });
      image.addEventListener('error', resolve, { once: true });
    });
  }));
  return Object.freeze({ fontsReady: Boolean(documentRef.fonts?.status === 'loaded'), imageCount: images.length });
}
