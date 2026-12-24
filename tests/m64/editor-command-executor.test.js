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
