import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { getNativeV2Template } from '../../src/templates/v2-native-template-catalog.js';

const group = [
  't04-modern-blue-corporate_modern',
  't05-simple-cv-graphic-web-designer_modern',
  't06-professional-cv-graphic-designer_modern'
];

test('J04.03 T04-T06 catalog metadata matches native HTML roots and declared capabilities', () => {
  for (const id of group) {
    const template = getNativeV2Template(id);
    assert.ok(template, id + ' must exist in the Native V2 catalog');
    assert.equal(template.id, id);
    assert.equal(template.version, '2.0.0');
    assert.equal(template.status, 'published');
    assert.equal(template.compatibility, 'v2-compatible');
    assert.equal(template.photo?.supported, true, id + ' must declare photo support');
    assert.ok(Array.isArray(template.supportedSections) && template.supportedSections.length > 0);
    assert.ok(template.capabilities && typeof template.capabilities === 'object');
    for (const key of ['v1VisualEquivalence', 'browserMeasurement', 'paginationEvidence', 'exportEvidence']) {
      assert.ok(Object.hasOwn(template.capabilities, key), id + ' must explicitly declare ' + key);
    }
    assert.ok(template.discovery?.searchable === true);
    assert.ok(Array.isArray(template.discovery.tags) && template.discovery.tags.length > 0);

    const assetPath = String(template.sourcePath || '').split('?')[0];
    assert.ok(assetPath.startsWith('src/templates/assets/v2/'));
    assert.ok(fs.existsSync(new URL('../../' + assetPath, import.meta.url)), id + ' source asset must exist');
    const html = fs.readFileSync(new URL('../../' + assetPath, import.meta.url), 'utf8');
    const rootId = html.match(/data-v2-template-id="([^"]+)"/)?.[1];
    const rootVersion = html.match(/data-v2-template-version="([^"]+)"/)?.[1];
    assert.equal(rootId, template.id, id + ' HTML root ID must match catalog ID');
    assert.equal(rootVersion, template.version, id + ' HTML root version must match catalog version');

    const htmlSections = [...html.matchAll(/data-v2-section="([^"]+)"/g)].map(match => match[1]);
    assert.deepEqual([...new Set(htmlSections)].sort(), [...new Set(template.supportedSections)].sort(),
      id + ' catalog supported sections must match HTML section bindings');
  }
});
