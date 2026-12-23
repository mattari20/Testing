import { migrateSkillsLanguagesSection } from './skills-languages.js';

export const M1_SCHEMA_VERSION = '2.0.0';

const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const clone = v => JSON.parse(JSON.stringify(v));
const makeId = prefix => prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10);
const assert = (ok, msg) => { if (!ok) throw new Error(msg); };

function normalizeField(field = {}) {
  assert(isObject(field), 'Field must be an object.');
  return { id: String(field.id || makeId('field')), type: String(field.type || 'text'), label: String(field.label || ''), value: field.value == null ? '' : clone(field.value), visibility: field.visibility !== false, order: Number.isFinite(field.order) ? field.order : 0, metadata: isObject(field.metadata) ? clone(field.metadata) : {} };
}
function normalizeEntry(entry = {}) {
  assert(isObject(entry), 'Entry must be an object.');
  return { id: String(entry.id || makeId('entry')), values: isObject(entry.values) ? clone(entry.values) : {}, visibility: entry.visibility !== false, order: Number.isFinite(entry.order) ? entry.order : 0, metadata: isObject(entry.metadata) ? clone(entry.metadata) : {} };
}
function normalizeSection(section = {}) {
  assert(isObject(section), 'Section must be an object.');
  const normalized = {
    id: String(section.id || makeId('section')),
    type: String(section.type || 'custom'),
    title: String(section.title || ''),
    visibility: section.visibility !== false,
    order: Number.isFinite(section.order) ? section.order : 0,
    fields: Array.isArray(section.fields) ? section.fields.map(normalizeField) : [],
    entries: Array.isArray(section.entries) ? section.entries.map(normalizeEntry) : [],
    repeatable: section.repeatable === true,
    metadata: isObject(section.metadata) ? clone(section.metadata) : {}
  };
  if (normalized.type === 'skills' || normalized.type === 'languages') {
    const migrated = migrateSkillsLanguagesSection(normalized);
    return { ...migrated, order: normalized.order };
  }
  return normalized;
}
function normalizeCareerData(data = {}) {
  assert(isObject(data), 'Career data must be an object.');
  return { identity: isObject(data.identity) ? clone(data.identity) : {}, sections: Array.isArray(data.sections) ? data.sections.map(normalizeSection) : [], assets: Array.isArray(data.assets) ? clone(data.assets) : [], metadata: isObject(data.metadata) ? clone(data.metadata) : {} };
}
function normalizeConfig(config = {}) {
  return { sectionOrder: Array.isArray(config.sectionOrder) ? [...config.sectionOrder] : [], hiddenSections: [...new Set(config.hiddenSections || [])], hiddenFields: [...new Set(config.hiddenFields || [])], hiddenEntries: [...new Set(config.hiddenEntries || [])], hiddenAssets: [...new Set(config.hiddenAssets || [])], hiddenIdentityFields: [...new Set(config.hiddenIdentityFields || [])], identityFields: [...new Set(config.identityFields || [])], fieldOrder: isObject(config.fieldOrder) ? clone(config.fieldOrder) : {}, entryOrder: isObject(config.entryOrder) ? clone(config.entryOrder) : {}, presentation: isObject(config.presentation) ? clone(config.presentation) : {}, template: isObject(config.template) ? clone(config.template) : null, metadata: isObject(config.metadata) ? clone(config.metadata) : {} };
}
const touch = object => { object.revision += 1; object.updatedAt = new Date().toISOString(); };

export function createMasterProfile(input = {}) {
  const now = new Date().toISOString();
  return { id: String(input.id || makeId('profile')), schemaVersion: M1_SCHEMA_VERSION, revision: 1, status: input.status || 'active', careerData: normalizeCareerData(input.careerData || input.data || {}), createdAt: input.createdAt || now, updatedAt: input.updatedAt || now, metadata: isObject(input.metadata) ? clone(input.metadata) : {} };
}
export function createTargetedCV(input = {}) {
  assert(input.masterProfileId, 'Targeted CV requires masterProfileId.');
  const now = new Date().toISOString();
  return { id: String(input.id || makeId('cv')), schemaVersion: M1_SCHEMA_VERSION, masterProfileId: String(input.masterProfileId), revision: 1, status: input.status || 'draft', title: String(input.title || 'Untitled CV'), configuration: normalizeConfig(input.configuration || {}), state: { kind: 'draft', revision: 1 }, createdAt: input.createdAt || now, updatedAt: input.updatedAt || now, metadata: isObject(input.metadata) ? clone(input.metadata) : {} };
}
export function getSection(profile, sectionId) { return profile.careerData.sections.find(s => s.id === sectionId) || null; }
export function getField(profile, sectionId, fieldId) { const s = getSection(profile, sectionId); return s ? s.fields.find(f => f.id === fieldId) || null : null; }
export function getEntry(profile, sectionId, entryId) { const s = getSection(profile, sectionId); return s ? s.entries.find(e => e.id === entryId) || null : null; }

export function addSection(profile, input) {
  const section = normalizeSection(input);
  section.order = profile.careerData.sections.length;
  profile.careerData.sections.push(section);
  touch(profile);
  return section;
}
export function removeSection(profile, sectionId) {
  const id = String(sectionId);
  const before = profile.careerData.sections.length;
  profile.careerData.sections = profile.careerData.sections.filter(s => s.id !== id);
  assert(profile.careerData.sections.length !== before, 'Section not found: ' + id);
  profile.careerData.sections.forEach((section, index) => { section.order = index; });
  touch(profile);
}
export function setSectionTitle(profile, sectionId, title) {
  const section = getSection(profile, sectionId);
  assert(section, 'Section not found: ' + sectionId);
  section.title = String(title ?? '');
  touch(profile);
  return section;
}
export function addField(profile, sectionId, input) {
  const s = getSection(profile, sectionId);
  assert(s, 'Section not found: ' + sectionId);
  const field = normalizeField(input);
  field.order = s.fields.length;
  s.fields.push(field);
  touch(profile);
  return field;
}
export function removeField(profile, sectionId, fieldId) {
  const s = getSection(profile, sectionId);
  assert(s, 'Section not found: ' + sectionId);
  const id = String(fieldId);
  const before = s.fields.length;
  s.fields = s.fields.filter(f => f.id !== id);
  assert(s.fields.length !== before, 'Field not found: ' + id);
  s.fields.forEach((field, index) => { field.order = index; });
  touch(profile);
}
export function setFieldDefinition(profile, sectionId, fieldId, patch = {}) {
  const field = getField(profile, sectionId, fieldId);
  assert(field, 'Field not found: ' + fieldId);
  const p = patch || {};
  if (p.label !== undefined) field.label = String(p.label ?? '');
  if (p.type !== undefined) field.type = String(p.type || 'text');
  if (p.value !== undefined) field.value = clone(p.value);
  if (p.metadata !== undefined && isObject(p.metadata)) field.metadata = clone(p.metadata);
  touch(profile);
  return field;
}
export function addEntry(profile, sectionId, input = {}) {
  const s = getSection(profile, sectionId);
  assert(s, 'Section not found: ' + sectionId);
  // Skills and Languages are repeatable by domain contract, even in legacy
  // records whose section metadata omitted repeatable=true. Keep the command
  // executor aligned with the editor renderer's supported add controls.
  const sectionType = String(s.type || '').toLowerCase();
  const supportsEntries = Boolean(s.repeatable) || sectionType === 'skills' || sectionType === 'languages';
  assert(supportsEntries, 'Entries require a repeatable section.');
  const entry = normalizeEntry(input);
  entry.order = s.entries.length;
  s.entries.push(entry);
  touch(profile);
  return entry;
}
export function duplicateEntry(profile, sectionId, entryId) {
  const s = getSection(profile, sectionId);
  assert(s, 'Section not found: ' + sectionId);
  const source = getEntry(profile, sectionId, entryId);
  assert(source, 'Entry not found: ' + entryId);
  const index = s.entries.findIndex(e => e.id === source.id);
  const copy = normalizeEntry({ ...clone(source), id: makeId('entry'), metadata: { ...clone(source.metadata), duplicatedFrom: source.id } });
  s.entries.splice(index + 1, 0, copy);
  s.entries.forEach((entry, i) => { entry.order = i; });
  touch(profile);
  return copy;
}
export function setSectionVisibility(profile, sectionId, visible) { const s = getSection(profile, sectionId); assert(s, 'Section not found: ' + sectionId); s.visibility = Boolean(visible); touch(profile); }
export function setFieldVisibility(profile, sectionId, fieldId, visible) { const f = getField(profile, sectionId, fieldId); assert(f, 'Field not found: ' + fieldId); f.visibility = Boolean(visible); touch(profile); }
export function setEntryValues(profile, sectionId, entryId, values = {}) {
  const entry = getEntry(profile, sectionId, entryId);
  assert(entry, 'Entry not found: ' + entryId);
  assert(isObject(values), 'Entry values must be an object.');
  entry.values = clone(values);
  touch(profile);
  return entry;
}
export function setEntryVisibility(profile, sectionId, entryId, visible) { const e = getEntry(profile, sectionId, entryId); assert(e, 'Entry not found: ' + entryId); e.visibility = Boolean(visible); touch(profile); }
export function setTargetedSectionVisibility(cv, sectionId, visible) {
  const id = String(sectionId);
  const hidden = new Set(cv.configuration.hiddenSections || []);
  if (visible) hidden.delete(id); else hidden.add(id);
  cv.configuration.hiddenSections = [...hidden];
  cv.revision += 1; cv.state.revision += 1; cv.updatedAt = new Date().toISOString();
}
export function setTargetedFieldVisibility(cv, sectionId, fieldId, visible) {
  const key = String(sectionId) + ':' + String(fieldId);
  const hidden = new Set(cv.configuration.hiddenFields || []);
  if (visible) hidden.delete(key); else hidden.add(key);
  cv.configuration.hiddenFields = [...hidden];
  cv.revision += 1; cv.state.revision += 1; cv.updatedAt = new Date().toISOString();
}
export function setTargetedEntryVisibility(cv, sectionId, entryId, visible) {
  const key = String(sectionId) + ':' + String(entryId);
  const hidden = new Set(cv.configuration.hiddenEntries || []);
  if (visible) hidden.delete(key); else hidden.add(key);
  cv.configuration.hiddenEntries = [...hidden];
  cv.revision += 1; cv.state.revision += 1; cv.updatedAt = new Date().toISOString();
}
export function setTargetedAssetVisibility(cv, assetId, visible) {
  const id = String(assetId);
  const hidden = new Set(cv.configuration.hiddenAssets || []);
  if (visible) hidden.delete(id); else hidden.add(id);
  cv.configuration.hiddenAssets = [...hidden];
  cv.revision += 1; cv.state.revision += 1; cv.updatedAt = new Date().toISOString();
}

export function configureTargetedCV(cv, patch = {}) {
  const p = patch || {};
  cv.configuration = normalizeConfig({ ...cv.configuration, ...p, presentation: { ...cv.configuration.presentation, ...(isObject(p.presentation) ? p.presentation : {}) }, metadata: { ...cv.configuration.metadata, ...(isObject(p.metadata) ? p.metadata : {}) } });
  cv.revision += 1; cv.state.revision += 1; cv.updatedAt = new Date().toISOString(); return cv.configuration;
}
export function setSectionOrder(cv, order) { assert(Array.isArray(order), 'Section order must be an array.'); cv.configuration.sectionOrder = [...order]; cv.revision += 1; cv.state.revision += 1; cv.updatedAt = new Date().toISOString(); }
export function setFieldOrder(cv, sectionId, order) { assert(Array.isArray(order), 'Field order must be an array.'); cv.configuration.fieldOrder[sectionId] = [...order]; cv.revision += 1; cv.state.revision += 1; cv.updatedAt = new Date().toISOString(); }
export function setEntryOrder(cv, sectionId, order) { assert(Array.isArray(order), 'Entry order must be an array.'); cv.configuration.entryOrder[sectionId] = [...order]; cv.revision += 1; cv.state.revision += 1; cv.updatedAt = new Date().toISOString(); }
export function createDocumentSnapshot(profile, cv) { assert(cv.masterProfileId === profile.id, 'Targeted CV ownership is invalid.'); return { schemaVersion: M1_SCHEMA_VERSION, snapshotType: 'targeted-cv', capturedAt: new Date().toISOString(), masterProfileRevision: profile.revision, targetedCVRevision: cv.revision, targetedCVStateRevision: cv.state.revision, masterProfileId: profile.id, targetedCVId: cv.id, careerData: clone(profile.careerData), configuration: clone(cv.configuration) }; }
export function cloneTargetedCV(cv, overrides = {}) { const copy = clone(cv); copy.id = makeId('cv'); copy.title = String(overrides.title || (cv.title + ' Copy')); copy.revision = 1; copy.state = { kind: 'draft', revision: 1 }; copy.createdAt = new Date().toISOString(); copy.updatedAt = copy.createdAt; return copy; }
export function validateMasterProfile(profile) {
  const errors = []; if (!profile || !profile.id) errors.push('Master Profile id is required.'); if (!profile || profile.schemaVersion !== M1_SCHEMA_VERSION) errors.push('Unsupported Master Profile schemaVersion.');
  const sections = profile && profile.careerData ? profile.careerData.sections : null; if (!Array.isArray(sections)) errors.push('careerData.sections must be an array.');
  const ids = new Set(); for (const s of sections || []) { if (ids.has(s.id)) errors.push('Duplicate section id: ' + s.id); ids.add(s.id); const fids = new Set(); for (const f of s.fields || []) { if (fids.has(f.id)) errors.push('Duplicate field id: ' + f.id); fids.add(f.id); } const eids = new Set(); for (const e of s.entries || []) { if (eids.has(e.id)) errors.push('Duplicate entry id: ' + e.id); eids.add(e.id); } }
  return { valid: errors.length === 0, errors };
}
export function validateTargetedCV(cv, profile) {
  const errors = []; if (!cv || !cv.id) errors.push('Targeted CV id is required.'); if (!profile || !cv || cv.masterProfileId !== profile.id) errors.push('Targeted CV ownership is invalid.'); if (!cv || cv.schemaVersion !== M1_SCHEMA_VERSION) errors.push('Unsupported Targeted CV schemaVersion.');
  const ids = new Set((profile && profile.careerData ? profile.careerData.sections : []).map(s => s.id)); for (const id of (cv && cv.configuration ? cv.configuration.sectionOrder : [])) if (!ids.has(id)) errors.push('Unknown section in configuration: ' + id);
  return { valid: errors.length === 0, errors };
}
export function validateM1(profile, cv) { const p = validateMasterProfile(profile); const c = validateTargetedCV(cv, profile); return { valid: p.valid && c.valid, profile: p, targetedCV: c }; }
export function toSerializable(value) { return clone(value); }
