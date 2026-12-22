import test from 'node:test';
import assert from 'node:assert/strict';
import { createEditorSession } from '../../src/application/editor-session.js';
import { createEditorCommand, COMMAND_TYPE } from '../../src/application/editor-command-contract.js';
import { executeEditorCommand } from '../../src/application/editor-command-executor.js';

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
