import test from 'node:test';
import assert from 'node:assert/strict';
import { renderEditorForm } from '../../src/ui/editor-form-renderer.js';
import { createEditorSurface } from '../../src/application/editor-surface.js';

test('form renderer emits V2 field bindings and escapes values',()=>{
  const e=createEditorSurface({profileData:{careerData:{sections:[{id:'s',title:'Contact',fields:[{id:'f',label:'Name',value:'<A>'}]}]}}});
  const r=renderEditorForm(e,e.getState().session.application.masterProfile);
  assert.match(r.html,/data-v2-editor-field="s:f"/);
  assert.match(r.html,/&lt;A&gt;/);
});

test('Skills and Languages always expose add-entry controls for legacy non-repeatable metadata',()=>{
  const e=createEditorSurface({profileData:{careerData:{sections:[
    {id:'skills',type:'skills',title:'Skills',repeatable:false,entries:[]},
    {id:'languages',type:'languages',title:'Languages',entries:[]}
  ]}}});
  const r=renderEditorForm(e,e.getState().session.application.masterProfile);
  assert.match(r.html,/\+ Add Skill<\/button>/);
  assert.match(r.html,/\+ Add Language<\/button>/);
});


test('Skills and Languages entry inputs have stable accessible names and useful examples',()=>{
  const e=createEditorSurface({profileData:{careerData:{sections:[
    {id:'skills',type:'skills',title:'Skills',repeatable:true,entries:[
      {id:'skill-1',values:{skill:'JavaScript',proficiency:4}},
      {id:'skill-2',values:{skill:'Project Management',proficiency:3}}
    ]},
    {id:'languages',type:'languages',title:'Languages',repeatable:true,entries:[
      {id:'language-1',values:{language:'Urdu',proficiency:5}}
    ]}
  ]}}});
  const r=renderEditorForm(e,e.getState().session.application.masterProfile,{configuration:{presentation:{listStyles:{skills:'stacked',languages:'stacked'},ratings:{skills:{style:'stars'},languages:{style:'stars'}}}}});
  assert.match(r.html,/aria-label="Skill" autocomplete="off" placeholder="e\.g\. JavaScript, Project Management"/);
  assert.match(r.html,/aria-label="Language" autocomplete="off" placeholder="e\.g\. English, Urdu"/);
  assert.match(r.html,/aria-label="skill proficiency level"/);
  assert.match(r.html,/aria-label="language proficiency level"/);
});
