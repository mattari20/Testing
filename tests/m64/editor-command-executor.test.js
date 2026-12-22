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

test('education entry updates preserve other qualification data',()=>{
  const profileData={
    careerData:{
      sections:[{
        id:'education',
        type:'education',
        title:'Education',
        repeatable:true,
        entries:[{
          id:'edu-1',
          values:{
            degree:'BS Computer Science',
            institution:'Punjab University',
            dates:'2019 - 2023',
            grade:'3.8 CGPA'
          }
        }]
      }]
    }
  };
  const s=createEditorSession({profileData});
  const out=executeEditorCommand(s,createEditorCommand({
    type:COMMAND_TYPE.UPDATE_ENTRY,
    target:{sectionId:'education',entryId:'edu-1'},
    payload:{values:{institution:'University of the Punjab'}}
  }));
  const values=out.application.masterProfile.careerData.sections[0].entries[0].values;
  assert.equal(values.institution,'University of the Punjab');
  assert.equal(values.degree,'BS Computer Science');
  assert.equal(values.dates,'2019 - 2023');
  assert.equal(values.grade,'3.8 CGPA');
  assert.equal(out.dirty,true);
});

test('education entry visibility is controlled independently from stored qualification values',()=>{
  const profileData={
    careerData:{
      sections:[{
        id:'education',
        type:'education',
        title:'Education',
        repeatable:true,
        entries:[{
          id:'edu-1',
          values:{degree:'BS',institution:'University',dates:'2019 - 2023'}
        }]
      }]
    }
  };
  const s=createEditorSession({profileData});
  const out=executeEditorCommand(s,createEditorCommand({
    type:COMMAND_TYPE.UPDATE_ENTRY,
    target:{sectionId:'education',entryId:'edu-1'},
    payload:{visibility:false}
  }));
  const entry=out.application.masterProfile.careerData.sections[0].entries[0];
  assert.equal(entry.visibility,false);
  assert.equal(entry.values.degree,'BS');
  assert.equal(entry.values.institution,'University');
});
