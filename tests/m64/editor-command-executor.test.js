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
