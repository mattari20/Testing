import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { listNativeV2Templates } from '../../src/templates/v2-native-template-catalog.js';

test('Native V2 inventory contains nine unique, complete catalog entries with existing source assets',()=>{
  const templates=listNativeV2Templates();
  assert.equal(templates.length,9);
  const ids=templates.map(item=>item.id);
  assert.equal(new Set(ids).size,ids.length,'template IDs must be unique');
  for(const item of templates){
    assert.ok(item.id&&item.name&&item.version, 'identity metadata is required');
    assert.equal(item.status,'published');
    assert.equal(item.compatibility,'v2-compatible');
    assert.ok(Array.isArray(item.supportedSections)&&item.supportedSections.length>0);
    assert.equal(typeof item.photo?.supported,'boolean');
    assert.ok(item.capabilities&&typeof item.capabilities==='object');
    for(const key of ['v1VisualEquivalence','browserMeasurement','paginationEvidence','exportEvidence']){
      assert.ok(Object.hasOwn(item.capabilities,key), key+' evidence status must be explicit');
    }
    const sourcePath=String(item.sourcePath||'').split('?')[0];
    assert.ok(sourcePath.startsWith('src/templates/assets/v2/'));
    assert.ok(fs.existsSync(new URL('../../'+sourcePath,import.meta.url)), 'missing source asset: '+sourcePath);
  }
});
