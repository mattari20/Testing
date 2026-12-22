import test from 'node:test';import assert from 'node:assert/strict';import {createCVEditorRuntime} from '../../src/application/cv-editor-runtime.js';import {createCVEditorPreviewPipeline} from '../../src/application/cv-editor-preview-pipeline.js';
const template={id:'test-template',version:'1.0.0'};
test('M2888-M2903 preview pipeline builds request from runtime',()=>{const r=createCVEditorRuntime();r.refresh();const p=createCVEditorPreviewPipeline({runtime:r,templateProvider:()=>template});const x=p.render();assert.equal(x.source.targetedCVId,r.getState().activeDocumentId);});
test('M2904-M2919 preview pipeline carries pagination pages',()=>{const r=createCVEditorRuntime();r.refresh();const p=createCVEditorPreviewPipeline({runtime:r,templateProvider:()=>template});const x=p.render();assert.ok(Array.isArray(x.pages));});
test('M2920-M2935 preview pipeline remains template-provider neutral',()=>{const r=createCVEditorRuntime();r.refresh();let calls=0;const p=createCVEditorPreviewPipeline({runtime:r,templateProvider:()=>{calls++;return template;}});p.render();assert.equal(calls,1);});
test('M2936-M2951 preview pipeline reads fresh runtime state',()=>{const r=createCVEditorRuntime();r.refresh();const p=createCVEditorPreviewPipeline({runtime:r,templateProvider:()=>template});const a=p.render();const s=r.getState().projection.sections[0];r.edit('section:'+s.id,{title:'Preview'});const b=p.render();assert.notEqual(a.requestId,b.requestId);});
test('M2952-M2967 destroyed preview pipeline is fenced',()=>{const r=createCVEditorRuntime();const p=createCVEditorPreviewPipeline({runtime:r,templateProvider:()=>template});p.destroy();assert.equal(p.render(),null);});
test('M2968-M2983 template provider receives an isolated runtime snapshot',()=>{
 const r=createCVEditorRuntime();r.refresh();
 const section=r.getState().projection.sections[0];
 const originalTitle=section.title;
 const p=createCVEditorPreviewPipeline({runtime:r,templateProvider:s=>{s.projection.sections[0].title='Provider Mutation';return template;}});
 const result=p.render();
 assert.notEqual(result.source.documentSnapshot.sections[0].title,'Provider Mutation');
 assert.equal(r.getState().projection.sections[0].title,originalTitle);
});
