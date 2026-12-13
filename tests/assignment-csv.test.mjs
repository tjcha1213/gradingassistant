import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newAssignment, exportCSV, assignmentCSVFilename } from '../lib/grading.ts';
test('assignment summary includes reviewed, draft, ungraded and excused submissions with separate grading status', () => {
  const a = { ...newAssignment(), title: 'Essay one', course: 'Course A', criteria: [{ id: 'c', name: 'Clarity', description: 'Clear writing', maxPoints: 5 }] };
  const base = { id: 'r', name: 'Reviewed student', studentId: '001', filename: 'essay.txt', text: 'Example student work.', status: 'reviewed', result: { scores: [{ criterionId: 'c', points: 3, feedback: 'Develop argument', evidence: '' }], summary: 'Helpful feedback', flags: [], model: 'test', gradedAt: '2026-12-01T12:00:00Z' }, review: [{ criterionId: 'c', points: 4, feedback: 'Adjusted', evidence: '' }] };
  a.submissions = [base, { ...base, id: 'd', name: 'Draft student', status: 'proposed', review: undefined }, { ...base, id: 'u', name: 'Ungraded student', status: 'ready', result: undefined, review: undefined }, { ...base, id: 'e', name: 'Excused student', exemption: 'excused' }];
  const csv = exportCSV(a, true, true);
  for (const name of ['Reviewed student', 'Draft student', 'Ungraded student', 'Excused student']) assert(csv.includes(name));
  assert(csv.includes('"reviewed","4","5","80.0"'));
  assert(csv.includes('"proposed","3","5","60.0"'));
  assert(csv.includes('"ready","","5",""'));
  assert(csv.includes('"excused","","5",""'));
  assert(csv.includes('"Essay one","Course A","2026-12-01T12:00:00Z"'));
  assert(!exportCSV(a).includes('Draft student')); assert(!exportCSV(a).includes('Ungraded student'));
  assert.equal(assignmentCSVFilename('Essay / One: "Draft"'), 'Essay - One- -Draft--grading-summary.csv');
  assert.equal(assignmentCSVFilename('...'), 'assignment-grading-summary.csv');
});
