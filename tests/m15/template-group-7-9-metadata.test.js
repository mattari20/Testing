import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { listNativeV2Templates, getNativeV2Template } from '../../src/templates/v2-native-template-catalog.js';

const group = [
  't05-simple-cv-graphic-web-designer_modern',
  't06-professional-cv-graphic-designer_modern',
  't07-professional-cv-store-manager-incharge_modern'
];
function readAsset(template) {
  const path = String(template.sourcePath || '').split('?')[0];
  assert.ok(path.startsWith('src/templates/assets/v2/'), template.id + ' must use a Native V2 asset');
  assert.ok(fs.existsSync(new URL('../../' + path, import.meta.url)), template.id + ' asset must exist');
  return fs.readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
}
test('J04.04 all nine catalog entries have unique IDs and exact HTML metadata/section parity', () => {
  const templates = listNativeV2Templates();
  assert.equal(templates.length, 9);
  assert.equal(new Set(templates.map(t => t.id)).size, 9);
  for (const t of templates) {
    assert.ok(t.id && t.name && t.version);
    assert.equal(t.status, 'published');
    assert.equal(t.compatibility, 'v2-compatible');
    assert.ok(t.photo && typeof t.photo.supported === 'boolean');
    assert.ok(Array.isArray(t.supportedSections) && t.supportedSections.length > 0);
    assert.equal(t.discovery?.searchable, true);
    assert.ok(Array.isArray(t.discovery.tags) && t.discovery.tags.length > 0);
    const html = readAsset(t);
    assert.equal(html.match(/data-v2-template-id="([^"]+)"/)?.[1], t.id);
    assert.equal(html.match(/data-v2-template-version="([^"]+)"/)?.[1], t.version);
    const sections = [...html.matchAll(/data-v2-section="([^"]+)"/g)].map(m => m[1]);
    // ATS identity bindings are not a catalog content section. The T01 Native
    // renderer supplies Skills/Languages dynamically rather than through static
    // HTML data-v2-section bindings.
    const dynamicSections = t.id === 't01-modern-minimalist-cv-design_modern' ? ['skills', 'languages'] : [];
    const catalogSections = [...new Set(t.supportedSections)].sort();
    const htmlSections = [...new Set(sections)].filter(section => section !== 'identity').sort();
    assert.deepEqual([...htmlSections, ...dynamicSections].sort(), catalogSections, t.id + ' catalog sections must be represented by static or documented dynamic bindings');
    assert.ok(sections.every(section => section === 'identity' || catalogSections.includes(section)), t.id + ' HTML must not bind undeclared content sections');
  }
});
test('J04.04 T05–T07 metadata and HTML root identity remain in parity', () => {
  for (const id of group) {
    const t = getNativeV2Template(id);
    assert.ok(t, id + ' must exist');
    assert.equal(t.photo.supported, true);
    const html = readAsset(t);
    assert.equal(html.match(/data-v2-template-id="([^"]+)"/)?.[1], id);
    assert.equal(html.match(/data-v2-template-version="([^"]+)"/)?.[1], t.version);
  }
});
test('J04.04 explicitly closes the T02/T03 metadata coverage gap', () => {
  for (const id of ['t02-professional-cv-design_modern', 't03-professional-cv-design_modern']) {
    const t = getNativeV2Template(id);
    assert.ok(t, id + ' must exist');
    const html = readAsset(t);
    assert.equal(html.match(/data-v2-template-id="([^"]+)"/)?.[1], id);
    assert.equal(html.match(/data-v2-template-version="([^"]+)"/)?.[1], t.version);
  }
});
