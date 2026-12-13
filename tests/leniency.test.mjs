import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leniencySchema, leniencyInstructions, leniencyLabel, leniencyLevels, leniencyStep } from '../lib/leniency.ts';
import { assignmentSchema, newAssignment, applyGradingResult } from '../lib/grading.ts';
test('leniency is opt-in, bounded and anchored to explicit rubric rules', () => {
  assert.equal(leniencyInstructions(), '');
  assert.equal(leniencyInstructions({ enabled: false, level: 100 }), '');
  for (const level of [-1, 101, 50.5]) assert.equal(leniencySchema.safeParse({ enabled: true, level }).success, false);
  assert.equal(leniencyLabel(0), 'Strict'); assert.equal(leniencyLabel(50), 'Balanced'); assert.equal(leniencyLabel(100), 'Very lenient');
  assert(leniencyInstructions({ enabled: true, level: 90 }).includes('upper end'));
  assert(leniencyInstructions({ enabled: true, level: 10 }).includes('lower end'));
  assert(leniencyInstructions({ enabled: true, level: 90 }).includes('Never apply a blanket score bonus'));
});
test('assignment setting and each grading run retain their own leniency value', () => {
  const a = newAssignment(); a.leniency = { enabled: true, level: 75 };
  assert.deepEqual(assignmentSchema.parse(a).leniency, a.leniency);
  const criteria = [{ id: 'c', name: 'Clarity', description: 'Clear prose', maxPoints: 5 }];
  const result = { scores: [{ criterionId: 'c', points: 4, feedback: 'Good', evidence: '' }], summary: 'Good work', flags: [], model: 'test', gradedAt: '2026-01-01', leniency: { enabled: true, level: 25 } };
  const s = { id: 's', name: 'Student', studentId: '', filename: 'work.txt', text: 'Student work', status: 'proposed', result };
  const next = applyGradingResult(s, { ...result, leniency: a.leniency }, criteria);
  assert.equal(next.result.leniency.level, 75); assert.equal(next.gradeHistory[0].leniency.level, 25);
});

test('ten distinct levels map the slider to grading descriptions and preserve the balanced midpoint', () => {
  assert.equal(leniencyLevels.length, 10);
  assert.equal(new Set(leniencyLevels.map(level => level.description)).size, 10);
  for (let step = 1; step <= 10; step++) {
    assert.equal(leniencyStep(step * 10), step);
    assert(leniencyInstructions({ enabled: true, level: step * 10 }).includes(`level ${step} of 10`));
  }
  assert.equal(leniencyLabel(50), 'Balanced');
  assert.equal(leniencyStep(83), 8); assert.equal(leniencyStep(0), 1);
});
