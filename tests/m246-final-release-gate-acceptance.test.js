import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FINAL_RELEASE_GATE_VERSION,
  evaluateFinalReleaseGate,
  assertFinalReleaseReady
} from '../src/release/final-release-gate.js';

const allEarlierPass = {
  R1: 'PASS',
  R2: 'PASS',
  R3: 'PASS',
  R4: 'PASS',
  R5: 'PASS',
  R6: 'PASS',
  R7: 'PASS'
};

test('M246 final release remains blocked when R8 is omitted', () => {
  const result = evaluateFinalReleaseGate(allEarlierPass);
  assert.equal(result.status, 'BLOCKED');
  assert.ok(result.blockers.includes('R8'));
  assert.equal(result.gates.find(gate => gate.name === 'R8')?.status, 'OPEN');
  assert.throws(() => assertFinalReleaseReady(result), /R8/);
});

test('M246 final release remains blocked when R8 is explicitly OPEN', () => {
  const result = evaluateFinalReleaseGate({ ...allEarlierPass, R8: 'OPEN' });
  assert.equal(result.status, 'BLOCKED');
  assert.deepEqual(result.blockers, ['R8']);
});

test('M246 final release becomes ready only when every gate R1-R8 is PASS', () => {
  const result = evaluateFinalReleaseGate({
    ...allEarlierPass,
    R8: { status: 'PASS', evidence: 'Owner-approved final release acceptance record.' }
  });
  assert.equal(result.version, '1.1.0');
  assert.equal(result.status, 'READY');
  assert.deepEqual(result.blockers, []);
  assert.equal(assertFinalReleaseReady(result), true);
});

test('M246 an R8 PASS claim is downgraded when any earlier gate is not PASS', () => {
  const result = evaluateFinalReleaseGate({
    ...allEarlierPass,
    R2: { status: 'CONDITIONAL', evidence: 'Credential rotation and history review remain open.' },
    R8: { status: 'PASS', evidence: 'Premature acceptance claim.' }
  });
  assert.equal(result.status, 'BLOCKED');
  assert.ok(result.blockers.includes('R2'));
  assert.ok(result.blockers.includes('R8'));
  assert.equal(result.gates.find(gate => gate.name === 'R8')?.status, 'BLOCKED');
});

test('M246 invalid gate statuses cannot be treated as release acceptance', () => {
  const result = evaluateFinalReleaseGate({
    ...allEarlierPass,
    R8: 'PASS',
    R3: 'PASSED'
  });
  assert.equal(result.status, 'BLOCKED');
  assert.ok(result.invalidStatuses.includes('R3'));
  assert.ok(result.blockers.includes('R3:INVALID_STATUS'));
});

test('M246 an empty gate record remains blocked with all eight gates outstanding', () => {
  const result = evaluateFinalReleaseGate({});
  assert.equal(result.status, 'BLOCKED');
  assert.deepEqual(result.blockers, ['R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7', 'R8']);
});
