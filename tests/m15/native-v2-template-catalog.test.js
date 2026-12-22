import assert from 'node:assert/strict';
import fs from 'node:fs';
import { listNativeV2Templates, getNativeV2Template } from '../../src/templates/v2-native-template-catalog.js';

const all = listNativeV2Templates();
assert.equal(all.length, 9);
for (const template of all) {
  assert.ok(['2.0.0','2.1.1','2.2.2'].includes(template.version));
  assert.equal(template.status, 'published');
  assert.equal(template.compatibility, 'v2-compatible');
  assert.ok(template.sourcePath.startsWith('src/templates/assets/v2/'));
}
assert.equal(getNativeV2Template('t02-professional-cv-design_modern').v1BaselineId, 't02-professional-cv-design_modern');
assert.equal(getNativeV2Template('t07-professional-cv-store-manager-incharge_modern').compatibility, 'v2-compatible');

console.log('Native V2 template catalog tests passed.');

assert.equal(getNativeV2Template('t01-modern-minimalist-cv-design_ats').version, '2.2.2');
assert.equal(getNativeV2Template('t01-modern-minimalist-cv-design_simple').version, '2.1.1');
assert.equal(getNativeV2Template('t01-modern-minimalist-cv-design_ats').v1BaselineId, undefined);
assert.equal(getNativeV2Template('t01-modern-minimalist-cv-design_simple').v1BaselineId, undefined);

const atsTemplate = getNativeV2Template('t01-modern-minimalist-cv-design_ats');
assert.ok(atsTemplate.supportedSections.includes('achievements'));
const atsHtml = fs.readFileSync(new URL('../../src/templates/assets/v2/t01-modern-minimalist-cv-design_ats.html', import.meta.url), 'utf8');
assert.match(atsHtml, /data-v2-template-version="2\.2\.2"/);
assert.match(atsHtml, /ats-grid\{display:block\}/);
assert.match(atsHtml, /\.v2-proficiency\{display:none!important\}/);
assert.match(atsHtml, /data-v2-section="achievements"/);
assert.doesNotMatch(atsHtml, /overflow:hidden/);

assert.equal((atsHtml.match(/data-v2-value="identity\.fullName"/g) || []).length, 1);
assert.ok(atsHtml.indexOf('class="ats-header"') < atsHtml.indexOf('data-v2-section="summary"'));
assert.ok(atsHtml.indexOf('data-v2-section="summary"') < atsHtml.indexOf('data-v2-section="experience"'));

assert.match(atsHtml, /identity\.whatsapp/);

const rendererSource = fs.readFileSync(new URL('../../src/render/native-v2-template-renderer.js', import.meta.url), 'utf8');
assert.match(rendererSource, /if\s*\(type\s*===\s*'identity'\)\s*continue/);
assert.match(rendererSource, /if\s*\(isAtsT01\s*&&\s*atsHeader\)\s*\{\s*atsHeader\.insertAdjacentElement\('afterend',\s*wrapper\)/);

assert.match(atsHtml, /ats-personal-section/);
assert.match(atsHtml, /ats-personal-label/);
assert.ok(atsHtml.includes('data-v2-value="identity.cnic"'));
assert.ok(atsHtml.includes('data-v2-value="identity.religion"'));
assert.ok(atsHtml.indexOf('class="ats-header"') < atsHtml.indexOf('ats-personal-section'));
assert.ok(atsHtml.indexOf('ats-personal-section') < atsHtml.indexOf('data-v2-section="summary"'));


const ids = all.map(template => template.id);
assert.equal(new Set(ids).size, ids.length, 'Native V2 template IDs must be unique');
for (const template of all) {
  const sourcePath = String(template.sourcePath || '').split('?')[0];
  assert.ok(sourcePath, template.id + ' must declare a source path');
  assert.ok(fs.existsSync(new URL('../../' + sourcePath, import.meta.url)), template.id + ' source file must exist');
  assert.ok(Array.isArray(template.supportedSections), template.id + ' must declare supported sections');
  assert.ok(template.photo && typeof template.photo.supported === 'boolean', template.id + ' must declare photo support');
  assert.ok(template.capabilities && typeof template.capabilities.browserMeasurement === 'string', template.id + ' must declare browser measurement status');
  assert.ok(template.discovery && Array.isArray(template.discovery.tags), template.id + ' must declare discovery tags');
}


// J04.02: T01 variants must keep catalog metadata aligned with their HTML roots.
for (const id of [
  't01-modern-minimalist-cv-design_ats',
  't01-modern-minimalist-cv-design_simple',
  't01-modern-minimalist-cv-design_modern'
]) {
  const template = getNativeV2Template(id);
  const assetPath = String(template.sourcePath).split('?')[0];
  const html = fs.readFileSync(new URL('../../' + assetPath, import.meta.url), 'utf8');
  const rootId = html.match(/data-v2-template-id="([^"]+)"/)?.[1];
  const rootVersion = html.match(/data-v2-template-version="([^"]+)"/)?.[1];
  assert.equal(rootId, template.id, id + ' HTML root ID must match catalog ID');
  assert.equal(rootVersion, template.version, id + ' HTML root version must match catalog version');
}
assert.equal(getNativeV2Template('t01-modern-minimalist-cv-design_ats').photo.supported, false);
assert.equal(getNativeV2Template('t01-modern-minimalist-cv-design_simple').photo.supported, true);
assert.equal(getNativeV2Template('t01-modern-minimalist-cv-design_modern').photo.supported, true);


// J04.03: T02–T04 catalog entries must match their native HTML root metadata.
for (const id of [
  't02-professional-cv-design_modern',
  't03-professional-cv-design_modern',
  't04-modern-blue-corporate_modern'
]) {
  const template = getNativeV2Template(id);
  const assetPath = String(template.sourcePath).split('?')[0];
  const html = fs.readFileSync(new URL('../../' + assetPath, import.meta.url), 'utf8');
  assert.equal(html.match(/data-v2-template-id="([^"]+)"/)?.[1], template.id, id + ' HTML root ID must match catalog ID');
  assert.equal(html.match(/data-v2-template-version="([^"]+)"/)?.[1], template.version, id + ' HTML root version must match catalog version');
  assert.equal(template.photo.supported, true, id + ' must declare its supported profile-photo capability');
  assert.ok(template.supportedSections.length > 0, id + ' must declare supported sections');
}


// J04.04: T05–T07 catalog entries must match their native HTML root metadata.
for (const id of [
  't05-simple-cv-graphic-web-designer_modern',
  't06-professional-cv-graphic-designer_modern',
  't07-professional-cv-store-manager-incharge_modern'
]) {
  const template = getNativeV2Template(id);
  const assetPath = String(template.sourcePath).split('?')[0];
  const html = fs.readFileSync(new URL('../../' + assetPath, import.meta.url), 'utf8');
  assert.equal(html.match(/data-v2-template-id="([^"]+)"/)?.[1], template.id, id + ' HTML root ID must match catalog ID');
  assert.equal(html.match(/data-v2-template-version="([^"]+)"/)?.[1], template.version, id + ' HTML root version must match catalog version');
  assert.equal(template.photo.supported, true, id + ' must declare its supported profile-photo capability');
  assert.ok(template.supportedSections.length > 0, id + ' must declare supported sections');
}
