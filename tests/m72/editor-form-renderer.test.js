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

test('personal information uses semantic input types and browser autocomplete',()=>{
  const e=createEditorSurface({profileData:{careerData:{identity:{
    fullName:'A User',
    jobTitle:'Engineer',
    email:'a@example.com',
    phone:'+92 300 1234567',
    location:'Lahore',
    website:'https://example.com',
    linkedin:'https://linkedin.com/in/example',
    whatsapp:'+92 300 1234567'
  },sections:[]}}});
  const r=renderEditorForm(e,e.getState().session.application.masterProfile);
  assert.match(r.html,/type="email" autocomplete="email"[^>]*data-v2-editor-identity-field="email"/);
  assert.match(r.html,/type="tel" autocomplete="tel" inputmode="tel"[^>]*data-v2-editor-identity-field="phone"/);
  assert.match(r.html,/type="url" autocomplete="url"[^>]*data-v2-editor-identity-field="website"/);
  assert.match(r.html,/type="url" autocomplete="url"[^>]*data-v2-editor-identity-field="linkedin"/);
  assert.match(r.html,/type="tel" autocomplete="tel" inputmode="tel"[^>]*data-v2-editor-identity-field="whatsapp"/);
  assert.match(r.html,/type="text" autocomplete="name"[^>]*data-v2-editor-identity-field="fullName"/);
});

test('personal information preserves hidden state and date-of-birth picker bindings',()=>{
  const e=createEditorSurface({profileData:{careerData:{identity:{fullName:'A User',dateOfBirth:'1990-04-25'},sections:[]}}});
  const r=renderEditorForm(e,e.getState().session.application.masterProfile);
  assert.match(r.html,/data-v2-editor-identity-date-display="dateOfBirth"/);
  assert.match(r.html,/class="editor-identity-date-picker" type="date" data-v2-editor-identity-field="dateOfBirth"/);
});


test('education entries expose accessible qualification, institution and date controls',()=>{
  const e=createEditorSurface({profileData:{careerData:{sections:[{id:'education',type:'education',title:'Education',repeatable:true,entries:[{id:'edu-1',values:{degree:'BS Computer Science',institution:'Punjab University',dates:'2019 - 2023'}}]}]}}});
  const r=renderEditorForm(e,e.getState().session.application.masterProfile);
  assert.match(r.html,/aria-label="Degree \/ Qualification"/);
  assert.match(r.html,/autocomplete="organization" aria-label="Institution"/);
  assert.match(r.html,/aria-label="Dates" placeholder="e\\.g\\. 2019 – 2023"/);
  assert.match(r.html,/data-v2-editor-command="add-entry"/);
});

test('education entries sort by completion year while retaining legacy date text',()=>{
  const e=createEditorSurface({profileData:{careerData:{sections:[{id:'education',type:'education',title:'Education',repeatable:true,entries:[
    {id:'edu-old',values:{degree:'Older qualification',institution:'College A',dates:'2010 - 2014'}},
    {id:'edu-new',values:{degree:'Newer qualification',institution:'University B',dates:'2019 - 2023'}},
    {id:'edu-mid',values:{degree:'Mid qualification',institution:'College C',dates:'2016 - 2018'}}
  ]}]}}});
  const r=renderEditorForm(e,e.getState().session.application.masterProfile);
  const oldIndex=r.html.indexOf('Older qualification'),newIndex=r.html.indexOf('Newer qualification'),midIndex=r.html.indexOf('Mid qualification');
  assert.ok(newIndex>=0&&midIndex>=0&&oldIndex>=0); assert.ok(newIndex<midIndex&&midIndex<oldIndex);
});
