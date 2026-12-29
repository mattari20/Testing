import { getV2PreviewWorkspaceEngine } from './v2-preview-workspace-engine.js';

export const CV_EDITOR_ZOOM_CONTROLLER_VERSION = '2.0.0';

/**
 * Compatibility facade. All geometry and transform writes are delegated to
 * the shared V2 preview workspace engine; this controller never touches DOM
 * transforms or stage dimensions itself.
 */
export function createCVEditorZoomController(options = {}) {
  const container = options.container;
  if (!container) throw new Error('Zoom controller requires container.');
  const engine = getV2PreviewWorkspaceEngine(container);
  return Object.freeze({
    version: CV_EDITOR_ZOOM_CONTROLLER_VERSION,
    get: () => engine.getZoom(),
    set: value => engine.setZoom(value),
    zoomIn: () => engine.setZoom(engine.getZoom() + 0.1),
    zoomOut: () => engine.setZoom(engine.getZoom() - 0.1),
    reset: () => engine.setZoom(1),
    destroy() {}
  });
}
