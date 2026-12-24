import test from 'node:test';
import assert from 'node:assert/strict';
import { createEditorCommandHistory } from '../../src/application/cv-editor-command-history.js';

function fixture(options = {}) {
  let value = { title:'A', count:0 };
  const history = createEditorCommandHistory({
    getSnapshot:()=>value,
    restoreSnapshot:next=>{ value=next; },
    maxHistory:2,
    ...options
  });
  return { get value(){return value;}, set value(next){value=next;}, history };
}

test('M1848-M1863 executes and records a command', () => {
  const f=fixture();
  f.history.execute({label:'Change title',do:()=>{f.value.title='B';}});
  assert.equal(f.value.title,'B');
  assert.equal(f.history.getState().pastCount,1);
});

test('M1864-M1879 undo restores the previous snapshot', () => {
  const f=fixture();
  f.history.execute({do:()=>{f.value.count=1;}});
  f.history.undo();
  assert.equal(f.value.count,0);
});

test('M1880-M1895 redo restores the edited snapshot', () => {
  const f=fixture();
  f.history.execute({do:()=>{f.value.count=1;}});
  f.history.undo();
  f.history.redo();
  assert.equal(f.value.count,1);
});

test('M1896-M1911 new command clears redo history', () => {
  const f=fixture();
  f.history.execute({do:()=>{f.value.count=1;}});
  f.history.undo();
  f.history.execute({do:()=>{f.value.count=2;}});
  assert.equal(f.history.getState().canRedo,false);
});

test('M1912-M1927 history is bounded and destroy is fenced', () => {
  const f=fixture();
  f.history.execute({do:()=>{f.value.count=1;}});
  f.history.execute({do:()=>{f.value.count=2;}});
  f.history.execute({do:()=>{f.value.count=3;}});
  assert.equal(f.history.getState().pastCount,2);
  f.history.destroy();
  assert.equal(f.history.execute({do:()=>{f.value.count=4;}}),null);
});

test('failed command execution rolls back partial state and does not create history', () => {
  const f=fixture();
  assert.throws(()=>f.history.execute({do:()=>{f.value.count=9;throw new Error('write failed');}}),/write failed/);
  assert.deepEqual(f.value,{title:'A',count:0});
  assert.equal(f.history.getState().pastCount,0);
  assert.equal(f.history.getState().canRedo,false);
});

test('failed undo keeps the command available for retry', () => {
  let value={count:0};
  let failRestore=false;
  const history=createEditorCommandHistory({
    getSnapshot:()=>value,
    restoreSnapshot:next=>{if(failRestore)throw new Error('restore unavailable');value=next;}
  });
  history.execute({do:()=>{value={count:1};}});
  failRestore=true;
  assert.throws(()=>history.undo(),/restore unavailable/);
  assert.equal(history.getState().canUndo,true);
  assert.equal(history.getState().canRedo,false);
  failRestore=false;
  history.undo();
  assert.deepEqual(value,{count:0});
});

test('failed redo keeps the redo record available for retry', () => {
  let value={count:0};
  let failRestore=false;
  const history=createEditorCommandHistory({
    getSnapshot:()=>value,
    restoreSnapshot:next=>{if(failRestore)throw new Error('restore unavailable');value=next;}
  });
  history.execute({do:()=>{value={count:1};}});
  history.undo();
  failRestore=true;
  assert.throws(()=>history.redo(),/restore unavailable/);
  assert.equal(history.getState().canRedo,true);
  assert.equal(history.getState().canUndo,false);
  failRestore=false;
  history.redo();
  assert.deepEqual(value,{count:1});
});

test('history snapshots and returned records are isolated from caller mutation', () => {
  const f=fixture();
  f.history.execute({do:()=>{f.value.count=1;}});
  const records=f.history.getHistory();
  records[0].before.count=88;
  f.history.undo();
  assert.equal(f.value.count,0);
});

test('clear removes both undo and redo records', () => {
  const f=fixture();
  f.history.execute({do:()=>{f.value.count=1;}});
  f.history.undo();
  f.history.clear();
  assert.equal(f.history.getState().canUndo,false);
  assert.equal(f.history.getState().canRedo,false);
});
