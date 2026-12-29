export const FINAL_RELEASE_GATE_VERSION = '1.1.0';

export const FINAL_RELEASE_GATES = Object.freeze([
  'R1',
  'R2',
  'R3',
  'R4',
  'R5',
  'R6',
  'R7',
  'R8'
]);

const ACCEPTED_STATUS = new Set(['PASS', 'OPEN', 'CONDITIONAL', 'BLOCKED']);

export function evaluateFinalReleaseGate(gates = {}) {
  const normalized = FINAL_RELEASE_GATES.map(name => ({
    name,
    status: String(gates?.[name]?.status || gates?.[name] || 'OPEN'),
    evidence: gates?.[name]?.evidence || null
  }));

  const earlierBlockers = normalized.filter(gate => gate.name !== 'R8' && gate.status !== 'PASS');
  const effective = normalized.map(gate => {
    if (gate.name === 'R8' && gate.status === 'PASS' && earlierBlockers.length) {
      return Object.freeze({
        ...gate,
        status: 'BLOCKED',
        evidence: 'R8 cannot pass while an earlier release gate is not PASS.'
      });
    }
    return Object.freeze(gate);
  });

  const invalid = effective.filter(gate => !ACCEPTED_STATUS.has(gate.status));
  // R8 is a required affirmative acceptance gate, not an optional summary field.
  // Every gate, including R8, must be explicitly PASS before release readiness.
  const blockers = effective.filter(gate => gate.status !== 'PASS');

  return Object.freeze({
    version: FINAL_RELEASE_GATE_VERSION,
    status: invalid.length === 0 && blockers.length === 0 ? 'READY' : 'BLOCKED',
    gates: Object.freeze(effective),
    blockers: Object.freeze([
      ...blockers.map(gate => gate.name),
      ...invalid.map(gate => gate.name + ':INVALID_STATUS')
    ]),
    invalidStatuses: Object.freeze(invalid.map(gate => gate.name))
  });
}

export function assertFinalReleaseReady(result) {
  if (result?.status !== 'READY') {
    throw new Error('Final release is blocked by: ' + (result?.blockers || []).join(', '));
  }
  return true;
}
