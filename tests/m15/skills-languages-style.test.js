import test from 'node:test';
import assert from 'node:assert/strict';
import { listNativeV2Templates } from '../../src/templates/v2-native-template-catalog.js';
import {
  getSkillsLanguagesPresentationContract, getAllowedProficiencyForListStyle,
  resolveSkillsLanguagesPresentation, UNIVERSAL_SKILLS_LANGUAGES_LIST_STYLES,
  UNIVERSAL_SKILLS_LANGUAGES_PROFICIENCY_STYLES
} from '../../src/templates/skills-languages-presentation-contract.js';
test('J04.06 every catalog template exposes universal Skills and Languages styles', () => {
  for (const template of listNativeV2Templates()) {
    const contract = getSkillsLanguagesPresentationContract(template.id);
    for (const type of ['skills','languages']) {
      assert.ok(contract[type].supported.includes(contract[type].default));
      assert.deepEqual(contract[type].supported, UNIVERSAL_SKILLS_LANGUAGES_LIST_STYLES);
      assert.deepEqual(contract[type].proficiency, UNIVERSAL_SKILLS_LANGUAGES_PROFICIENCY_STYLES);
      assert.ok(contract[type].proficiency.includes(contract[type].proficiencyDefault));
    }
  }
});
test('J04.06 proficiency choices are constrained by list presentation style', () => {
  const contract = getSkillsLanguagesPresentationContract('t04-modern-blue-corporate_modern');
  for (const style of ['tags','pills','compact','inline']) assert.deepEqual(getAllowedProficiencyForListStyle(contract.skills, style), ['off']);
  for (const style of ['bullets','stacked']) assert.deepEqual(getAllowedProficiencyForListStyle(contract.skills, style), ['off','text','stars','bars','dots']);
});
test('J04.06 invalid saved styles normalize without changing unrelated presentation settings', () => {
  const resolved = resolveSkillsLanguagesPresentation('t04-modern-blue-corporate_modern', {
    listStyles: { skills: 'unknown-style', languages: 'stacked' },
    ratings: { skills: { style: 'stars', values: { 'entry-1': 5 } }, languages: { style: 'bars', values: { 'entry-2': 4 } } },
    entrySort: { experience: 'desc' }, customPresentationFlag: true
  });
  const defaults = getSkillsLanguagesPresentationContract('t04-modern-blue-corporate_modern');
  assert.equal(resolved.listStyles.skills, defaults.skills.default);
  assert.equal(resolved.listStyles.languages, 'stacked');
  assert.equal(resolved.ratings.skills.style, 'off');
  assert.equal(resolved.ratings.languages.style, 'bars');
  assert.deepEqual(resolved.ratings.skills.values, {});
  assert.deepEqual(resolved.ratings.languages.values, {});
  assert.deepEqual(resolved.entrySort, { experience: 'desc' });
  assert.equal(resolved.customPresentationFlag, true);
});
