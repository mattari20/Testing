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

test('experience entries expose accessible fields and employer autocomplete',()=>{
  const e=createEditorSurface({profileData:{careerData:{sections:[{
    id:'experience',type:'experience',title:'Experience',repeatable:true,entries:[{
      id:'job-1',values:{role:'Engineer',company:'Example Ltd',startDate:'March 2021',endDate:'Present',description:'Built systems'}
    }]
  }]}}});
  const r=renderEditorForm(e,e.getState().session.application.masterProfile);
  assert.match(r.html,/autocomplete="organization-title" aria-label="Role"/);
  assert.match(r.html,/autocomplete="organization" aria-label="Company"/);
  assert.match(r.html,/aria-label="Start Date"/);
  assert.match(r.html,/aria-label="End Date"/);
  assert.match(r.html,/aria-label="Description"/);
  assert.match(r.html,/e\.g\. Present or June 2024/);
});

test('experience entries sort by end month and put explicitly current roles first',()=>{
  const e=createEditorSurface({profileData:{careerData:{sections:[{
    id:'experience',type:'experience',title:'Experience',repeatable:true,entries:[
      {id:'job-old',values:{role:'Older',company:'A',startDate:'2018-01',endDate:'2020-06'}},
      {id:'job-current',values:{role:'Current',company:'B',startDate:'2022-01',endDate:'Present'}},
      {id:'job-recent',values:{role:'Recent',company:'C',startDate:'2020-07',endDate:'2023-12'}}
    ]}
  }]}}});
  const r=renderEditorForm(e,e.getState().session.application.masterProfile);
  const current=r.html.indexOf('Current');
  const recent=r.html.indexOf('Recent');
  const old=r.html.indexOf('Older');
  assert.ok(current>=0&&recent>=0&&old>=0);
  assert.ok(current<recent&&recent<old);
});
