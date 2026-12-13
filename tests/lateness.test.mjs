import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lateness, defaultLatePolicy, timestampSchema } from '../lib/lateness.ts';
import { assignmentSchema, newAssignment, canGradeSubmission, exportCSV } from '../lib/grading.ts';
const policy = { enabled: true, percentPerDay: 10, capPercent: 30, graceHours: 1 };
const a = { dueAt: '2026-12-10T12:00:00Z', latePolicy: policy };
test('lateness respects exact deadline, grace boundary and each started 24-hour period', () => {
  assert.equal(lateness(a, { submittedAt: a.dueAt }, 8, 10).status, 'On time');
  assert.equal(lateness(a, { submittedAt: '2026-12-10T13:00:00Z' }, 8, 10).status, 'Within grace period');
  const first = lateness(a, { submittedAt: '2026-12-10T13:00:01Z' }, 8, 10);
  assert.equal(first.daysLate, 1); assert.equal(first.deduction, 1); assert.equal(first.adjustedScore, 7);
  assert.equal(lateness(a, { submittedAt: '2026-12-11T13:00:00Z' }, 8, 10).daysLate, 1);
  assert.equal(lateness(a, { submittedAt: '2026-12-11T13:00:01Z' }, 8, 10).daysLate, 2);
});
test('timezone offsets, individual deadlines, caps and floor are applied deterministically', () => {
  assert.equal(lateness(a, { submittedAt: '2026-12-10T07:00:00-05:00' }, 8, 10).status, 'On time');
  assert.equal(lateness(a, { submittedAt: '2026-12-11T12:00:00Z', extensionUntil: '2026-12-12T12:00:00Z' }, 8, 10).deduction, 0);
  assert.equal(lateness(a, { submittedAt: '2026-12-20T12:00:00Z' }, 8, 10).deduction, 3);
  assert.equal(lateness(a, { submittedAt: '2026-12-20T12:00:00Z' }, 2, 10).adjustedScore, 0);
  assert.equal(timestampSchema.safeParse('not a date').success, false);
});
test('unknown timestamps never create a guessed penalty; waived and excused work are distinct', () => {
  assert.equal(defaultLatePolicy.enabled, false);
  assert.equal(lateness(a, {}, 8, 10).adjustedScore, null);
  assert.equal(lateness({ dueAt: a.dueAt }, {}, 8, 10).adjustedScore, 8);
  assert.equal(lateness(a, { exemption: 'late_penalty' }, 8, 10).adjustedScore, 8);
  assert.equal(lateness(a, { exemption: 'excused' }, 8, 10).adjustedScore, null);
  assert.equal(lateness({}, {}, 8, 10).adjustedScore, 8);
});
test('saved timing survives validation; exports separate raw score and late penalty and leave excused grades blank', () => {
  const assignment = { ...newAssignment(), ...a, criteria: [{ id: 'c', name: 'Analysis', description: 'Clear analysis', maxPoints: 10 }], confirmed: true };
  const scores = [{ criterionId: 'c', points: 8, feedback: 'Good', evidence: '' }];
  const submission = { id: 's', name: 'Student', studentId: '', filename: 'work.txt', text: 'A complete test submission.', status: 'reviewed', submittedAt: '2026-12-10T13:00:01Z', result: { scores, summary: 'Good', flags: [], model: 'test', gradedAt: '2026-12-11T00:00:00Z' }, review: scores };
  assignment.submissions = [submission, { ...submission, id: 'excused', name: 'Excused student', exemption: 'excused', exemptionNote: 'Approved absence', result: undefined, review: undefined, status: 'ready' }];
  const parsed = assignmentSchema.parse(assignment);
  assert.equal(canGradeSubmission(parsed.submissions[1]), false);
  assert.equal(canGradeSubmission({ ...parsed.submissions[1], exemption: 'late_penalty' }), true);
  const csv = exportCSV(parsed);
  assert(csv.includes('"7","10","70.0"')); assert(csv.includes('"Rubric score before late deduction","Late deduction"'));
  assert(csv.includes('"Excused student","","work.txt","excused","","10",""'));
  assert(csv.includes('Approved absence')); assert.equal(submission.result.scores[0].points, 8);
});
