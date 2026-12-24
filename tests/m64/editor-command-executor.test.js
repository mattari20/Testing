import test from 'node:test';
import assert from 'node:assert/strict';
import { createEditorSession } from '../../src/application/editor-session.js';
import { createEditorCommand, COMMAND_TYPE } from '../../src/application/editor-command-contract.js';
import { executeEditorCommand } from '../../src/application/editor-command-executor.js';
import { bindEditorActions } from '../../src/ui/editor-dom-controller.js';

test('editor executor mutates canonical field through a command',()=>{
  const s=createEditorSession({profileData:{careerData:{identity:{fullName:'A'},sections:[{id:'contact',type:'custom',fields:[{id:'email',label:'Email',value:'old'}]}]}}});
  const c=createEditorCommand({type:COMMAND_TYPE.SET_FIELD,target:{sectionId:'contact',fieldId:'email'},payload:{value:'new'}});
  const out=executeEditorCommand(s,c);
  assert.equal(out.application.masterProfile.careerData.sections[0].fields[0].value,'new');
  assert.equal(out.dirty,true);
});


test('legacy Skills and Languages sections accept add-entry commands when repeatable metadata is absent',()=>{
  const session=createEditorSession({profileData:{careerData:{identity:{fullName:'A'},sections:[
    {id:'skills',type:'skills',title:'Skills',repeatable:false,entries:[]},
    {id:'languages',type:'languages',title:'Languages',entries:[]}
  ]}}});
  const withSkill=executeEditorCommand(session,createEditorCommand({
    type:COMMAND_TYPE.ADD_ENTRY,target:{sectionId:'skills'},payload:{values:{skill:'JavaScript'}}
  }));
  const withLanguage=executeEditorCommand(withSkill,createEditorCommand({
    type:COMMAND_TYPE.ADD_ENTRY,target:{sectionId:'languages'},payload:{values:{language:'English'}}
  }));
  const sections=withLanguage.application.masterProfile.careerData.sections;
  assert.equal(sections.find(section=>section.id==='skills').entries.length,1);
  assert.equal(sections.find(section=>section.id==='skills').entries[0].values.skill,'JavaScript');
  assert.equal(sections.find(section=>section.id==='languages').entries.length,1);
  assert.equal(sections.find(section=>section.id==='languages').entries[0].values.language,'English');
});


test('editor action binding parses double-escaped JSON command attributes',()=>{
  let clickHandler=null;
  let dispatched=null;
  const element={
    dataset:{
      v2EditorCommand:'add-entry',
      v2Target:encodeURIComponent(JSON.stringify({sectionId:'skills'})),
      v2Payload:encodeURIComponent(JSON.stringify({values:{}}))
    }
  };
  const root={
    addEventListener(type,handler){if(type==='click')clickHandler=handler;},
    removeEventListener(){},
    contains(node){return node===element;}
  };
  const surface={dispatch(command){dispatched=command;}};
  const binding=bindEditorActions(root,surface);
  clickHandler({target:{closest:()=>element}});
  assert.equal(dispatched.type,'add-entry');
  assert.deepEqual(dispatched.target,{sectionId:'skills'});
  assert.deepEqual(dispatched.payload,{values:{}});
  binding.destroy();
});

test('identity edits update the canonical profile and mark the session dirty',()=>{
  const s=createEditorSession({profileData:{careerData:{identity:{fullName:'A User',email:'old@example.com'},sections:[]}}});
  const out=executeEditorCommand(s,createEditorCommand({
    type:COMMAND_TYPE.SET_IDENTITY,
    target:{key:'email'},
    payload:{value:'new@example.com'}
  }));
  assert.equal(out.application.masterProfile.careerData.identity.email,'new@example.com');
  assert.equal(out.dirty,true);
});

test('optional identity fields can be added and removed without affecting core identity',()=>{
  const s=createEditorSession({profileData:{careerData:{identity:{fullName:'A User',email:'a@example.com'},sections:[]}}});
  const added=executeEditorCommand(s,createEditorCommand({
    type:COMMAND_TYPE.ADD_IDENTITY_FIELD,
    payload:{key:'website'}
  }));
  assert.equal(added.application.masterProfile.careerData.identity.website,'');
  assert.ok(added.application.targetedCV.configuration.identityFields.includes('website'));
  const removed=executeEditorCommand(added,createEditorCommand({
    type:COMMAND_TYPE.REMOVE_IDENTITY_FIELD,
    target:{key:'website'}
  }));
  assert.equal(removed.application.masterProfile.careerData.identity.website,undefined);
  assert.ok(!removed.application.targetedCV.configuration.identityFields.includes('website'));
  assert.equal(removed.application.masterProfile.careerData.identity.fullName,'A User');
});

test('core identity fields cannot be removed',()=>{
  const s=createEditorSession({profileData:{careerData:{identity:{fullName:'A User'},sections:[]}}});
  assert.throws(()=>executeEditorCommand(s,createEditorCommand({
    type:COMMAND_TYPE.REMOVE_IDENTITY_FIELD,
    target:{key:'fullName'}
  })),/Core identity fields cannot be removed/);
});


test('setting proficiency updates only the selected skill entry, including duplicate names',()=>{
  const profileData={careerData:{sections:[
    {id:'skills',type:'skills',title:'Skills',repeatable:true,entries:[
      {id:'skill-a',values:{skill:'JavaScript',proficiency:2}},
      {id:'skill-b',values:{skill:'JavaScript',proficiency:4}}
    ]},
    {id:'languages',type:'languages',title:'Languages',repeatable:true,entries:[]}
  ]}};
  const s=createEditorSession({profileData});
  const out=executeEditorCommand(s,createEditorCommand({
    type:COMMAND_TYPE.SET_ITEM_RATING,
    target:{sectionType:'skills',entryId:'skill-a'},
    payload:{rating:5}
  }));
  const entries=out.application.masterProfile.careerData.sections[0].entries;
  assert.equal(entries[0].values.proficiency,5);
  assert.equal(entries[1].values.proficiency,4);
  assert.equal(out.dirty,true);
});

test('hiding a skill preserves its name and individual proficiency',()=>{
  const profileData={careerData:{sections:[
    {id:'skills',type:'skills',title:'Skills',repeatable:true,entries:[
      {id:'skill-a',values:{skill:'JavaScript',proficiency:5},visibility:true}
    ]},
    {id:'languages',type:'languages',title:'Languages',repeatable:true,entries:[]}
  ]}};
  const s=createEditorSession({profileData});
  const out=executeEditorCommand(s,createEditorCommand({
    type:COMMAND_TYPE.SET_VISIBILITY,
    target:{kind:'entry',sectionId:'skills',entryId:'skill-a'},
    payload:{visible:false}
  }));
  const entry=out.application.masterProfile.careerData.sections[0].entries[0];
  assert.equal(entry.visibility,true);
  assert.equal(out.application.targetedCV.configuration.hiddenEntries.includes('skills:skill-a'),true);
  assert.equal(entry.values.skill,'JavaScript');
  assert.equal(entry.values.proficiency,5);
});


test('projects updates preserve unrelated values, entry identity, ordering, visibility, and metadata',()=>{
  const session=createEditorSession({profileData:{careerData:{sections:[
    {id:'projects',type:'projects',title:'Projects',repeatable:true,entries:[
      {id:'project-1',values:{name:'Student Portal',role:'Developer',description:'Original'},visibility:true,order:4,metadata:{source:'manual'}}
    ]}
  ]}}});
  const out=executeEditorCommand(session,createEditorCommand({
    type:COMMAND_TYPE.UPDATE_ENTRY,
    target:{sectionId:'projects',entryId:'project-1'},
    payload:{values:{description:'Updated description'}}
  }));
  const entry=out.application.masterProfile.careerData.sections[0].entries[0];
  assert.equal(entry.id,'project-1');
  assert.deepEqual(entry.values,{name:'Student Portal',role:'Developer',description:'Updated description'});
  assert.equal(entry.order,4);
  assert.equal(entry.visibility,true);
  assert.deepEqual(entry.metadata,{source:'manual'});
});

test('hiding achievements changes targeted visibility without deleting canonical achievement data',()=>{
  const session=createEditorSession({profileData:{careerData:{sections:[
    {id:'achievements',type:'achievements',title:'Achievements',repeatable:true,entries:[
      {id:'award-1',values:{title:'Dean List',date:'2025',description:'Academic distinction'},visibility:true,order:2,metadata:{source:'user'}}
    ]}
  ]}}});
  const out=executeEditorCommand(session,createEditorCommand({
    type:COMMAND_TYPE.SET_VISIBILITY,
    target:{kind:'entry',sectionId:'achievements',entryId:'award-1'},
    payload:{visible:false}
  }));
  const entry=out.application.masterProfile.careerData.sections[0].entries[0];
  assert.ok(out.application.targetedCV.configuration.hiddenEntries.includes('achievements:award-1'));
  assert.deepEqual(entry.values,{title:'Dean List',date:'2025',description:'Academic distinction'});
  assert.equal(entry.id,'award-1');
  assert.equal(entry.order,2);
  assert.deepEqual(entry.metadata,{source:'user'});
});




test('custom section creation rejects blank titles, duplicate IDs, and core section types',()=>{
  const session=createEditorSession({profileData:{careerData:{sections:[{id:'custom-1',type:'custom',title:'Awards'}]}}});
  assert.throws(()=>executeEditorCommand(session,createEditorCommand({
    type:COMMAND_TYPE.ADD_SECTION,payload:{id:'custom-2',type:'custom',title:'   '}
  })),/Section title is required/);
  assert.throws(()=>executeEditorCommand(session,createEditorCommand({
    type:COMMAND_TYPE.ADD_SECTION,payload:{id:'custom-1',type:'custom',title:'Duplicate'}
  })),/Section ID already exists/);
  assert.throws(()=>executeEditorCommand(session,createEditorCommand({
    type:COMMAND_TYPE.ADD_SECTION,payload:{id:'skills-copy',type:'skills',title:'Skills'}
  })),/Only custom sections/);
});

test('custom section rename trims titles and rejects blank names without losing section data',()=>{
  const session=createEditorSession({profileData:{careerData:{sections:[
    {id:'custom-1',type:'custom',title:'Old Title',fields:[{id:'field-1',label:'Award',value:'Gold'}],metadata:{source:'user'}}
  ]}}});
  const out=executeEditorCommand(session,createEditorCommand({
    type:COMMAND_TYPE.SET_SECTION_TITLE,target:{sectionId:'custom-1'},payload:{title:'  Awards & Honours  '}
  }));
  const section=out.application.masterProfile.careerData.sections[0];
  assert.equal(section.title,'Awards & Honours');
  assert.equal(section.fields[0].value,'Gold');
  assert.deepEqual(section.metadata,{source:'user'});
  assert.throws(()=>executeEditorCommand(out,createEditorCommand({
    type:COMMAND_TYPE.SET_SECTION_TITLE,target:{sectionId:'custom-1'},payload:{title:'  '}
  })),/Section title cannot be empty/);
});

test('section removal protects core sections and clears only the removed section configuration',()=>{
  const session=createEditorSession({profileData:{careerData:{sections:[
    {id:'summary',type:'summary',title:'Summary',fields:[{id:'summary-field',label:'Summary',value:'Keep'}]},
    {id:'custom-1',type:'custom',title:'Awards',fields:[{id:'award',label:'Award',value:'Gold'}]}
  ]}}});
  session.application.targetedCV.configuration.hiddenSections=['custom-1'];
  session.application.targetedCV.configuration.sectionOrder=['summary','custom-1'];
  session.application.targetedCV.configuration.fieldOrder['custom-1']=['award'];
  session.application.targetedCV.configuration.hiddenFields=['custom-1:award'];
  assert.throws(()=>executeEditorCommand(session,createEditorCommand({
    type:COMMAND_TYPE.REMOVE_SECTION,target:{sectionId:'summary'}
  })),/Core CV sections cannot be removed/);
  const out=executeEditorCommand(session,createEditorCommand({
    type:COMMAND_TYPE.REMOVE_SECTION,target:{sectionId:'custom-1'}
  }));
  assert.deepEqual(out.application.masterProfile.careerData.sections.map(section=>section.id),['summary']);
  assert.ok(!out.application.targetedCV.configuration.hiddenSections.includes('custom-1'));
  assert.ok(!out.application.targetedCV.configuration.hiddenFields.some(key=>key.startsWith('custom-1:')));
  assert.ok(!out.application.targetedCV.configuration.sectionOrder.includes('custom-1'));
});

test('section reordering requires every existing section exactly once',()=>{
  const session=createEditorSession({profileData:{careerData:{sections:[
    {id:'one',type:'custom',title:'One'},{id:'two',type:'custom',title:'Two'}
  ]}}});
  assert.throws(()=>executeEditorCommand(session,createEditorCommand({
    type:COMMAND_TYPE.REORDER,target:{kind:'section'},payload:{order:['one','one']}
  })),/every existing section exactly once/);
  assert.throws(()=>executeEditorCommand(session,createEditorCommand({
    type:COMMAND_TYPE.REORDER,target:{kind:'section'},payload:{order:['one','unknown']}
  })),/every existing section exactly once/);
  const out=executeEditorCommand(session,createEditorCommand({
    type:COMMAND_TYPE.REORDER,target:{kind:'section'},payload:{order:['two','one']}
  }));
  assert.deepEqual(out.application.targetedCV.configuration.sectionOrder,['two','one']);
});
