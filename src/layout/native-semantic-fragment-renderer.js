export const NATIVE_SEMANTIC_FRAGMENT_RENDERER_VERSION = '1.0.0';
function nodeAtPath(root, path) {
  if (!Array.isArray(path) || path.some(index => !Number.isInteger(index) || index < 0)) return null;
  return path.reduce((node, index) => node?.childNodes?.[index] || null, root);
}
function pageFragments(page) { return (page?.columns || []).flatMap(column => column.fragments || []); }
function ancestorOf(ancestor, node) { return ancestor !== node && ancestor.contains?.(node); }
export function composeNativeSemanticPageFragments(model, renderedRoot, documentRef = renderedRoot?.ownerDocument) {
  if (!model || model.status !== 'ready' || !Array.isArray(model.pages) || model.pageCount !== model.pages.length || !model.pageCount) throw new TypeError('A ready canonical semantic page model is required.');
  if (!renderedRoot?.cloneNode || !documentRef?.createElement) throw new TypeError('A rendered native template root and browser document are required.');
  const sources = new Map();
  for (const page of model.pages) for (const fragment of pageFragments(page)) {
    const source = fragment.source;
    if (!source?.id || !Array.isArray(source.sourcePath)) return Object.freeze({status:'fallback-required',pages:Object.freeze([]),diagnostics:Object.freeze([{code:'NATIVE_SOURCE_PATH_MISSING',severity:'warning',blockId:fragment.blockId}])});
    sources.set(fragment.blockId, source);
    if (Math.abs(Number(fragment.sourceStart)||0)>0.01 || Math.abs(Number(fragment.sourceEnd)-Number(source.height))>0.75) return Object.freeze({status:'fallback-required',pages:Object.freeze([]),diagnostics:Object.freeze([{code:'PARTIAL_NATIVE_BLOCK_UNSUPPORTED',severity:'warning',blockId:fragment.blockId,message:'A template-specific split renderer is required; native source content was not clipped.'}])});
  }
  const pages = model.pages.map(pageModel => {
    const selected = pageFragments(pageModel), selectedIds = new Set(selected.map(fragment => fragment.blockId));
    const clone = renderedRoot.cloneNode(true), selectedNodes = new Set(), candidates = [];
    for (const [id, source] of sources) {
      const node = nodeAtPath(clone, source.sourcePath);
      if (!node) return null;
      candidates.push({id,node});
      if (selectedIds.has(id)) selectedNodes.add(node);
    }
    candidates.sort((a,b) => ancestorOf(a.node,b.node) ? 1 : ancestorOf(b.node,a.node) ? -1 : 0);
    for (const {id,node} of candidates) {
      if (selectedIds.has(id)) continue;
      if (![...selectedNodes].some(selectedNode => ancestorOf(node,selectedNode))) node.remove();
    }
    const sheet = documentRef.createElement('div');
    sheet.className = 'v2-semantic-page-sheet';
    sheet.setAttribute('data-v2-semantic-page',String(pageModel.index));
    sheet.style.cssText = 'position:relative;box-sizing:border-box;width:210mm;height:297mm;min-height:297mm;overflow:hidden;break-after:page;page-break-after:always;background:#fff;';
    clone.setAttribute('data-v2-semantic-page-content',String(pageModel.index));
    sheet.appendChild(clone);
    return Object.freeze({index:pageModel.index,element:sheet,sourceBlockIds:Object.freeze(selected.map(fragment=>fragment.blockId))});
  });
  if (pages.some(page=>!page)) return Object.freeze({status:'fallback-required',pages:Object.freeze([]),diagnostics:Object.freeze([{code:'NATIVE_SOURCE_NODE_NOT_FOUND',severity:'warning',message:'A measured source node could not be resolved in the native template clone.'}])});
  return Object.freeze({status:'ready',pages:Object.freeze(pages),diagnostics:Object.freeze([])});
}
