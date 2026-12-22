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
