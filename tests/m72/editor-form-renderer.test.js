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
