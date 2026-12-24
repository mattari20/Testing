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


test('experience entries expose accessible fields and employer autocomplete',()=>{
  const e=createEditorSurface({profileData:{careerData:{sections:[{
    id:'experience',type:'experience',title:'Experience',repeatable:true,entries:[
      {id:'job-1',values:{role:'Engineer',company:'Example Ltd',startDate:'March 2021',endDate:'Present',description:'Built systems'}}
    ]
  }]}}});
  const r=renderEditorForm(e,e.getState().session.application.masterProfile);
  assert.match(r.html,/autocomplete="organization-title" aria-label="Role"/);
  assert.match(r.html,/autocomplete="organization" aria-label="Company"/);
  assert.match(r.html,/aria-label="Start Date"/);
  assert.match(r.html,/aria-label="End Date"/);
  assert.match(r.html,/aria-label="Description"/);
  assert.ok(r.html.includes('e.g. Present or June 2024'));
});

test('experience entries sort by end month and put explicitly current roles first',()=>{
  const e=createEditorSurface({profileData:{careerData:{sections:[{
    id:'experience',type:'experience',title:'Experience',repeatable:true,entries:[
      {id:'job-old',values:{role:'Older',company:'A',startDate:'2018-01',endDate:'2020-06'}},
      {id:'job-current',values:{role:'Current',company:'B',startDate:'2022-01',endDate:'Present'}},
      {id:'job-recent',values:{role:'Recent',company:'C',startDate:'2020-07',endDate:'2023-12'}}
    ]
  }]}}});
  const r=renderEditorForm(e,e.getState().session.application.masterProfile);
  const current=r.html.indexOf('Current');
  const recent=r.html.indexOf('Recent');
  const old=r.html.indexOf('Older');
  assert.ok(current>=0&&recent>=0&&old>=0);
  assert.ok(current<recent&&recent<old);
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
  assert.ok(r.html.includes('autocomplete="off" aria-label="Skill"'));
  assert.ok(r.html.includes('placeholder="e.g. JavaScript, Project Management"'));
  assert.ok(r.html.includes('autocomplete="off" aria-label="Language"'));
  assert.ok(r.html.includes('placeholder="e.g. English, Urdu"'));
  assert.match(r.html,/aria-label="skill proficiency level"/);
  assert.match(r.html,/aria-label="language proficiency level"/);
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

 
test('education entries expose accessible qualification, institution and date controls',()=>{
  const e=createEditorSurface({profileData:{careerData:{sections:[{id:'education',type:'education',title:'Education',repeatable:true,entries:[{id:'edu-1',values:{degree:'BS Computer Science',institution:'Punjab University',dates:'2019 - 2023'}}]}]}}});
  const r=renderEditorForm(e,e.getState().session.application.masterProfile);
  assert.match(r.html,/aria-label="Degree \/ Qualification"/);
  assert.match(r.html,/autocomplete="organization" aria-label="Institution"/);
  assert.match(r.html,/aria-label="Dates"[^>]*placeholder="e\.g\. 2019 – 2023"/);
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
  assert.ok(newIndex>=0&&midIndex>=0&&oldIndex>=0);
  assert.ok(newIndex<midIndex&&midIndex<oldIndex);
});
