import test from 'node:test';
import assert from 'node:assert/strict';
import { createMasterProfile, createTargetedCV } from '../../src/core/career-document-core.js';
import { createCVApplication } from '../../src/application/cv-application.js';
import { executeEditorCommand } from '../../src/application/editor-command-executor.js';
import { createEditorCommand, COMMAND_TYPE } from '../../src/application/editor-command-contract.js';
import { PROFICIENCY_LABELS, migrateSkillsLanguagesSection } from '../../src/core/skills-languages.js';
import { getSkillsLanguagesPresentationContract, getAllowedProficiencyForListStyle, resolveSkillsLanguagesPresentation, UNIVERSAL_SKILLS_LANGUAGES_LIST_STYLES, UNIVERSAL_SKILLS_LANGUAGES_PROFICIENCY_STYLES } from '../../src/templates/skills-languages-presentation-contract.js';

const oldProfileData = {
  id: 'profile-r7',
  careerData: {
    identity: { fullName: 'Test User' },
    sections: [
      { id:'skills', type:'skills', title:'Skills', fields:[{id:'skillsText', value:'JavaScript, HTML, CSS'}], entries:[], repeatable:false },
      { id:'languages', type:'languages', title:'Languages', fields:[{id:'languagesText', value:'English, Urdu'}], entries:[], repeatable:false }
    ]
  }
};

test('legacy Skills/Languages fields migrate to stable entries', () => {
  const profile=createMasterProfile(oldProfileData);
  const skills=profile.careerData.sections.find(s=>s.type==='skills');
  const languages=profile.careerData.sections.find(s=>s.type==='languages');
  assert.equal(skills.repeatable,true);
  assert.deepEqual(skills.fields,[]);
  assert.deepEqual(skills.entries.map(e=>e.values.skill),['JavaScript','HTML','CSS']);
  assert.equal(new Set(skills.entries.map(e=>e.id)).size,3);
  assert.equal(languages.repeatable,true);
  assert.deepEqual(languages.entries.map(e=>e.values.language),['English','Urdu']);
});

test('entry proficiency is independent and survives duplicate names', () => {
  const profile=createMasterProfile({
    careerData:{sections:[
      {id:'skills',type:'skills',fields:[],entries:[
        {id:'s1',values:{skill:'JavaScript',proficiency:5}},
        {id:'s2',values:{skill:'JavaScript',proficiency:2}}
      ],repeatable:true},
      {id:'languages',type:'languages',fields:[],entries:[],repeatable:true}
    ]}
  });
  const skills=profile.careerData.sections.find(s=>s.type==='skills');
  assert.deepEqual(skills.entries.map(e=>e.values.proficiency),[5,2]);
});

test('targeted CV migration moves legacy ratings into entry data and clears name-keyed ratings', () => {
  const app=createCVApplication({
    profileData:oldProfileData,
    cvData:{
      title:'R7 Test',
      configuration:{
        template:{id:'t03-professional-cv-design_modern',version:'2.0.0'},
        presentation:{ratings:{skills:{style:'text',values:{JavaScript:5,HTML:4}},languages:{style:'text',values:{English:5}}}}
      }
    }
  });
  const skills=app.masterProfile.careerData.sections.find(s=>s.type==='skills');
  const languages=app.masterProfile.careerData.sections.find(s=>s.type==='languages');
  assert.deepEqual(skills.entries.map(e=>e.values.proficiency),[5,4,0]);
  assert.deepEqual(languages.entries.map(e=>e.values.proficiency),[5,0]);
  assert.deepEqual(app.targetedCV.configuration.presentation.ratings.skills.values,{});
});

test('SET_ITEM_RATING writes proficiency to one entry, not a name-keyed map', () => {
  const app=createCVApplication({
    profileData:{careerData:{sections:[
      {id:'skills',type:'skills',fields:[],entries:[{id:'s1',values:{skill:'JavaScript',proficiency:2}}],repeatable:true},
      {id:'languages',type:'languages',fields:[],entries:[],repeatable:true}
    ]}},
    cvData:{configuration:{template:{id:'t03-professional-cv-design_modern',version:'2.0.0'}}}
  });
  executeEditorCommand(app && {
    application:{masterProfile:app.masterProfile,targetedCV:app.targetedCV}
  }, createEditorCommand({
    type:'set-item-rating',
    target:{sectionType:'skills',entryId:'s1'},
    payload:{sectionType:'skills',entryId:'s1',rating:5}
  }));
  const entry=app.masterProfile.careerData.sections.find(s=>s.type==='skills').entries[0];
  assert.equal(entry.values.proficiency,5);
  assert.equal(app.targetedCV.configuration.presentation.ratings.skills.values.s1,undefined);
});

test('template contracts define independent defaults and supported presentation variants', () => {
  const t01=getSkillsLanguagesPresentationContract('t01-modern-minimalist-cv-design_modern');
  const t04=getSkillsLanguagesPresentationContract('t04-modern-blue-corporate_modern');
  assert.equal(t01.skills.default,'tags');
  assert.equal(t04.languages.default,'stacked');
  assert.equal(t04.languages.proficiencyDefault,'bars');
  assert.ok(t04.languages.proficiency.includes('bars'));
  assert.notEqual(t01.languages.default,t04.languages.proficiencyDefault);
});


test('all current templates and future fallback expose the universal style library', () => {
  const templateIds = [
    't01-modern-minimalist-cv-design_ats',
    't01-modern-minimalist-cv-design_simple',
    't01-modern-minimalist-cv-design_modern',
    't02-professional-cv-design_modern',
    't03-professional-cv-design_modern',
    't04-modern-blue-corporate_modern',
    't05-simple-cv-graphic-web-designer_modern',
    't06-professional-cv-graphic-designer_modern',
    't07-professional-cv-store-manager-incharge_modern'
  ];

  assert.deepEqual(UNIVERSAL_SKILLS_LANGUAGES_LIST_STYLES, ['tags','pills','compact','inline','bullets','stacked']);
  assert.deepEqual(UNIVERSAL_SKILLS_LANGUAGES_PROFICIENCY_STYLES, ['off','text','stars','bars','dots']);

  for (const templateId of [...templateIds, 'future-template-that-does-not-exist-yet']) {
    const contract=getSkillsLanguagesPresentationContract(templateId);
    for (const type of ['skills','languages']) {
      assert.deepEqual(contract[type].supported, UNIVERSAL_SKILLS_LANGUAGES_LIST_STYLES);
      assert.deepEqual(contract[type].proficiency, UNIVERSAL_SKILLS_LANGUAGES_PROFICIENCY_STYLES);
      assert.deepEqual(getAllowedProficiencyForListStyle(contract[type],'tags'),['off']);
      assert.deepEqual(getAllowedProficiencyForListStyle(contract[type],'pills'),['off']);
      assert.deepEqual(getAllowedProficiencyForListStyle(contract[type],'compact'),['off']);
      assert.deepEqual(getAllowedProficiencyForListStyle(contract[type],'inline'),['off']);
      assert.deepEqual(getAllowedProficiencyForListStyle(contract[type],'bullets'),['off','text','stars','bars','dots']);
      assert.deepEqual(getAllowedProficiencyForListStyle(contract[type],'stacked'),['off','text','stars','bars','dots']);
    }
  }
});

test('Skills and Languages share display-style rating compatibility', () => {
  const contract=getSkillsLanguagesPresentationContract('t01-modern-minimalist-cv-design_modern');
  assert.deepEqual(getAllowedProficiencyForListStyle(contract.skills,'tags'),['off']);
  assert.deepEqual(getAllowedProficiencyForListStyle(contract.skills,'compact'),['off']);
  assert.deepEqual(getAllowedProficiencyForListStyle(contract.skills,'bullets'),['off','text','stars','bars','dots']);
  assert.deepEqual(getAllowedProficiencyForListStyle(contract.languages,'pills'),['off']);
  assert.deepEqual(getAllowedProficiencyForListStyle(contract.languages,'compact'),['off']);
  assert.deepEqual(getAllowedProficiencyForListStyle(contract.languages,'stacked'),['off','text','stars','bars','dots']);

  const resolved=resolveSkillsLanguagesPresentation('t01-modern-minimalist-cv-design_modern',{
    listStyles:{skills:'compact',languages:'pills'},
    ratings:{skills:{style:'dots'},languages:{style:'stars'}}
  });
  assert.equal(resolved.ratings.skills.style,'off');
  assert.equal(resolved.ratings.languages.style,'off');
});

test('changing a non-rating style clamps existing Skills and Languages ratings to Off', () => {
  const app=createCVApplication({
    profileData:{careerData:{sections:[
      {id:'skills',type:'skills',fields:[],entries:[{id:'s1',values:{skill:'JavaScript',proficiency:5}}],repeatable:true},
      {id:'languages',type:'languages',fields:[],entries:[{id:'l1',values:{language:'English',proficiency:4}}],repeatable:true}
    ]}},
    cvData:{configuration:{
      template:{id:'t01-modern-minimalist-cv-design_modern',version:'2.0.0'},
      presentation:{listStyles:{skills:'bullets',languages:'stacked'},ratings:{skills:{style:'dots'},languages:{style:'stars'}}}
    }}
  });
  executeEditorCommand({application:{masterProfile:app.masterProfile,targetedCV:app.targetedCV}},createEditorCommand({
    type:'set-list-style',target:{sectionType:'skills'},payload:{sectionType:'skills',style:'compact'}
  }));
  assert.equal(app.targetedCV.configuration.presentation.ratings.skills.style,'off');

  executeEditorCommand({application:{masterProfile:app.masterProfile,targetedCV:app.targetedCV}},createEditorCommand({
    type:'set-list-style',target:{sectionType:'languages'},payload:{sectionType:'languages',style:'pills'}
  }));
  assert.equal(app.targetedCV.configuration.presentation.ratings.languages.style,'off');
});


test('Languages use the dedicated six-level proficiency vocabulary', () => {
  assert.deepEqual(PROFICIENCY_LABELS.languages, [
    '', 'Basic', 'Conversational', 'Proficient', 'Fluent', 'Native / Bilingual'
  ]);
});

test('language proficiency updates only the selected entry when names are duplicated', () => {
  const app=createCVApplication({
    profileData:{careerData:{sections:[
      {id:'skills',type:'skills',fields:[],entries:[],repeatable:true},
      {id:'languages',type:'languages',fields:[],entries:[
        {id:'lang-english-uk',values:{language:'English',proficiency:3}},
        {id:'lang-english-us',values:{language:'English',proficiency:5}}
      ],repeatable:true}
    ]}},
    cvData:{configuration:{template:{id:'t03-professional-cv-design_modern',version:'2.0.0'}}}
  });
  executeEditorCommand({application:{masterProfile:app.masterProfile,targetedCV:app.targetedCV}},createEditorCommand({
    type:COMMAND_TYPE.SET_ITEM_RATING,
    target:{sectionType:'languages',entryId:'lang-english-uk'},
    payload:{sectionType:'languages',entryId:'lang-english-uk',rating:4}
  }));
  const entries=app.masterProfile.careerData.sections.find(s=>s.type==='languages').entries;
  assert.equal(entries[0].values.proficiency,4);
  assert.equal(entries[1].values.proficiency,5);
});

test('hiding a language preserves its name, proficiency, order, and metadata', () => {
  const app=createCVApplication({
    profileData:{careerData:{sections:[
      {id:'skills',type:'skills',fields:[],entries:[],repeatable:true},
      {id:'languages',type:'languages',fields:[],entries:[
        {id:'lang-urdu',values:{language:'Urdu',proficiency:5},order:7,metadata:{source:'user'},visibility:true}
      ],repeatable:true}
    ]}},
    cvData:{configuration:{template:{id:'t03-professional-cv-design_modern',version:'2.0.0'}}}
  });
  executeEditorCommand({application:{masterProfile:app.masterProfile,targetedCV:app.targetedCV}},createEditorCommand({
    type:COMMAND_TYPE.SET_VISIBILITY,
    target:{kind:'entry',sectionId:'languages',entryId:'lang-urdu'},
    payload:{visible:false}
  }));
  const entry=app.masterProfile.careerData.sections.find(s=>s.type==='languages').entries[0];
  assert.equal(app.targetedCV.configuration.hiddenEntries.includes('languages:lang-urdu'),true);
  assert.equal(entry.values.language,'Urdu');
  assert.equal(entry.values.proficiency,5);
  assert.deepEqual(entry.metadata,{source:'user'});
});

test('language migration trims names, clamps proficiency, and preserves explicit entry identity', () => {
  const migrated=migrateSkillsLanguagesSection({
    id:'languages',
    type:'languages',
    title:'Languages',
    repeatable:true,
    fields:[],
    entries:[
      {id:'lang-1',values:{language:'  English  ',proficiency:9},visibility:true,metadata:{origin:'manual'}},
      {id:'lang-2',values:{language:'Urdu',proficiency:2},visibility:false,metadata:{origin:'import'}}
    ]
  });
  assert.deepEqual(migrated.entries.map(entry=>entry.id),['lang-1','lang-2']);
  assert.deepEqual(migrated.entries.map(entry=>entry.values.language),['English','Urdu']);
  assert.deepEqual(migrated.entries.map(entry=>entry.values.proficiency),[5,2]);
  assert.equal(migrated.entries[1].visibility,false);
  assert.deepEqual(migrated.entries[0].metadata,{origin:'manual'});
});


test('partially migrated sections retain legacy field values without duplicating existing entries',()=>{
  const section={
    id:'skills-mixed',type:'skills',title:'Skills',repeatable:true,
    fields:[
      {id:'legacy-a',value:'JavaScript, HTML, CSS'},
      {id:'legacy-hidden',value:'Private Skill',visibility:false}
    ],
    entries:[
      {id:'existing-js',values:{skill:'JavaScript',proficiency:4},metadata:{source:'modern'}},
      {id:'existing-js-duplicate',values:{skill:'JavaScript',proficiency:2},metadata:{source:'separate-entry'}}
    ],
    metadata:{migratedAt:'2026-01-01T00:00:00.000Z',custom:'preserve'}
  };
  const migrated=migrateSkillsLanguagesSection(section);
  assert.deepEqual(migrated.entries.map(entry=>entry.values.skill),['JavaScript','JavaScript','HTML','CSS']);
  assert.deepEqual(migrated.entries.slice(0,2).map(entry=>entry.id),['existing-js','existing-js-duplicate']);
  assert.equal(migrated.entries[0].values.proficiency,4);
  assert.deepEqual(migrated.entries[0].metadata,{source:'modern'});
  assert.deepEqual(migrated.entries.slice(2).map(entry=>entry.metadata.migratedFromFieldId),['legacy-a','legacy-a']);
  assert.equal(migrated.entries.some(entry=>entry.values.skill==='Private Skill'),false);
  assert.equal(migrated.metadata.migratedAt,'2026-01-01T00:00:00.000Z');
  assert.equal(migrated.metadata.custom,'preserve');
});

test('partially migrated language sections preserve existing proficiency and import missing legacy values',()=>{
  const migrated=migrateSkillsLanguagesSection({
    id:'languages-mixed',type:'languages',title:'Languages',repeatable:true,
    fields:[{id:'legacy-languages',value:'English, Urdu, Punjabi'}],
    entries:[{id:'language-english',values:{language:'English',proficiency:5},metadata:{source:'user'}}],
    metadata:{migratedAt:'2026-02-01T00:00:00.000Z'}
  });
  assert.deepEqual(migrated.entries.map(entry=>entry.values.language),['English','Urdu','Punjabi']);
  assert.equal(migrated.entries[0].values.proficiency,5);
  assert.equal(migrated.entries[0].id,'language-english');
  assert.deepEqual(migrated.entries[0].metadata,{source:'user'});
  assert.deepEqual(migrated.entries.slice(1).map(entry=>entry.metadata.migratedFromFieldId),['legacy-languages','legacy-languages']);
  assert.equal(migrated.metadata.migratedAt,'2026-02-01T00:00:00.000Z');
});
