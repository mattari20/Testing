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


test('updating a project entry preserves unrelated fields and entry metadata',()=>{
  const s=createEditorSession({profileData:{careerData:{sections:[
    {id:'projects',type:'projects',title:'Projects',repeatable:true,entries:[
      {id:'project-1',values:{name:'Student Portal',role:'Developer',description:'Original'},visibility:true,order:2,metadata:{source:'manual'}}
    ]}
  ]}}});
  const out=executeEditorCommand(s,createEditorCommand({
    type:COMMAND_TYPE.UPDATE_ENTRY,
    target:{sectionId:'projects',entryId:'project-1'},
    payload:{values:{description:'Updated description'}}
  }));
  const entry=out.application.masterProfile.careerData.sections[0].entries[0];
  assert.deepEqual(entry.values,{name:'Student Portal',role:'Developer',description:'Updated description'});
  assert.equal(entry.order,2);
  assert.deepEqual(entry.metadata,{source:'manual'});
});

test('hiding an achievement keeps its content in the canonical profile',()=>{
  const s=createEditorSession({profileData:{careerData:{sections:[
    {id:'achievements',type:'achievements',title:'Achievements',repeatable:true,entries:[
      {id:'award-1',values:{title:'Dean List',date:'2025',description:'Academic distinction'},visibility:true}
    ]}
  ]}}});
  const out=executeEditorCommand(s,createEditorCommand({
    type:COMMAND_TYPE.SET_VISIBILITY,
    target:{kind:'entry',sectionId:'achievements',entryId:'award-1'},
    payload:{visible:false}
  }));
  const entry=out.application.masterProfile.careerData.sections[0].entries[0];
  assert.equal(out.application.targetedCV.configuration.hiddenEntries.includes('achievements:award-1'),true);
  assert.deepEqual(entry.values,{title:'Dean List',date:'2025',description:'Academic distinction'});
});
