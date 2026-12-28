import { createNativeSemanticPageModel } from './native-semantic-page-model.js';

/** Measure the rendered native preview root without changing visible pagination. */
export async function measureNativePreviewSemanticModel(input = {}) {
  const root = input.root;
  const documentRef = input.document || root?.ownerDocument;
  if (!root || !documentRef?.body?.appendChild) throw new TypeError('A rendered native root and browser document are required.');
  const host = documentRef.createElement('div');
  host.setAttribute('data-v2-semantic-measurement-host', 'true');
  host.style.cssText = 'position:absolute;left:-100000px;top:0;width:210mm;visibility:visible;opacity:0;pointer-events:none;overflow:visible;contain:layout';
  host.appendChild(root);
  documentRef.body.appendChild(host);
  try {
    return await createNativeSemanticPageModel({
      root, template: input.template || {},
      page: input.page || { width: 793.7008, height: 1122.5197, margins: 48 },
      capabilities: input.capabilities || input.template?.pageDecorations || {}
    });
  } finally { host.remove(); }
}
