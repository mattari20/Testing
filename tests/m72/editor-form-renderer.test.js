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

test('education entries expose accessible qualification, institution and date controls',()=>{
  const e=createEditorSurface({profileData:{careerData:{sections:[{
    id:'education',type:'education',title:'Education',repeatable:true,entries:[{
      id:'edu-1',values:{degree:'BS Computer Science',institution:'Punjab University',dates:'2019 - 2023'}
    }]
  }]}}});
  const r=renderEditorForm(e,e.getState().session.application.masterProfile);
  assert.match(r.html,/aria-label="Degree / Qualification"/);
  assert.match(r.html,/aria-label="Institution" placeholder="Institution"[^>]*autocomplete="organization"/);
  assert.match(r.html,/aria-label="Dates" placeholder="e\.g\. 2019 – 2023"/);
  assert.match(r.html,/data-v2-editor-command="add-entry"/);
});

test('education entries sort by completion year while retaining legacy date text',()=>{
  const e=createEditorSurface({profileData:{careerData:{sections:[{
    id:'education',type:'education',title:'Education',repeatable:true,entries:[
      {id:'edu-old',values:{degree:'Older qualification',institution:'College A',dates:'2010 - 2014'}},
      {id:'edu-new',values:{degree:'Newer qualification',institution:'University B',dates:'2019 - 2023'}},
      {id:'edu-mid',values:{degree:'Mid qualification',institution:'College C',dates:'2016 - 2018'}}
    ]}
  }]}}});
  const r=renderEditorForm(e,e.getState().session.application.masterProfile);
  const oldIndex=r.html.indexOf('Older qualification');
  const newIndex=r.html.indexOf('Newer qualification');
  const midIndex=r.html.indexOf('Mid qualification');
  assert.ok(newIndex>=0&&midIndex>=0&&oldIndex>=0);
  assert.ok(newIndex<midIndex&&midIndex<oldIndex);
});
