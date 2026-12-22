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


test('Projects and Achievements entry controls expose accessible names for every field',()=>{
  const e=createEditorSurface({profileData:{careerData:{sections:[
    {id:'projects',type:'projects',title:'Projects',repeatable:true,entries:[
      {id:'project-1',values:{name:'Student Portal',role:'Developer',description:'Built a portal'}}
    ]},
    {id:'achievements',type:'achievements',title:'Achievements',repeatable:true,entries:[
      {id:'achievement-1',values:{title:'Dean List',date:'2025',description:'Academic distinction'}}
    ]}
  ]}}});
  const html=renderEditorForm(e,e.getState().session.application.masterProfile).html;
  assert.match(html,/aria-label="Name"[^>]*data-v2-editor-entry-field/);
  assert.match(html,/aria-label="Role"[^>]*data-v2-editor-entry-field/);
  assert.match(html,/aria-label="Description"[^>]*data-v2-editor-entry-field/);
  assert.match(html,/aria-label="Title"[^>]*data-v2-editor-entry-field/);
  assert.match(html,/aria-label="Date"[^>]*data-v2-editor-entry-field/);
});

test('Custom section fields expose their configured accessible names and safely escaped values',()=>{
  const e=createEditorSurface({profileData:{careerData:{sections:[
    {id:'certificates',type:'custom',title:'Certificates',repeatable:false,fields:[
      {id:'certificateName',label:'Certificate Name',type:'text',value:'Safety <Leadership>'},
      {id:'issuer',label:'Issuing Organization',type:'text',value:'Training Institute'}
    ]}
  ]}}});
  const html=renderEditorForm(e,e.getState().session.application.masterProfile).html;
  assert.match(html,/aria-label="Certificate Name"[^>]*data-v2-editor-field="certificates:certificateName"/);
  assert.match(html,/aria-label="Issuing Organization"[^>]*data-v2-editor-field="certificates:issuer"/);
  assert.match(html,/Safety &lt;Leadership&gt;/);
});


test('date of birth keeps valid calendar dates formatted and leaves invalid dates unchanged',()=>{
  const e=createEditorSurface({profileData:{careerData:{identity:{fullName:'A',dateOfBirth:'2024-02-29'}}}});
  const html=renderEditorForm(e,e.getState().session.application.masterProfile).html;
  assert.match(html,/value="29th February, 2024"/);
  const invalid=createEditorSurface({profileData:{careerData:{identity:{fullName:'A',dateOfBirth:'2025-02-29'}}}});
  const invalidHtml=renderEditorForm(invalid,invalid.getState().session.application.masterProfile).html;
  assert.match(invalidHtml,/value="2025-02-29"/);
});

test('profile photo input advertises only supported image types and the documented size ceiling',()=>{
  const e=createEditorSurface({profileData:{careerData:{identity:{fullName:'A'},assets:[]}}});
  const html=renderEditorForm(e,e.getState().session.application.masterProfile).html;
  assert.match(html,/accept="image\/jpeg,image\/png,image\/webp"/);
  assert.match(html,/data-v2-photo-max-bytes="2097152"/);
  assert.match(html,/aria-label="Upload profile photo \(JPG, PNG or WebP, up to 2 MB\)"/);
});
