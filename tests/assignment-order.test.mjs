import { test } from 'node:test';
import assert from 'node:assert/strict';
import { updateAssignmentInPlace } from '../lib/assignment-order.ts';
import { newAssignment } from '../lib/grading.ts';
test('selection, edits and saves preserve card order and new assignments append', () => {
  const items = ['First', 'Second', 'Third'].map(title => ({ assignment: { ...newAssignment(), title }, revision: 1 }));
  const original = items.map(item => item.assignment.id);
  for (const item of [...items].reverse()) {
    const result = updateAssignmentInPlace(items, { ...item, assignment: { ...item.assignment, title: 'Edited' }, revision: 2 });
    assert.deepEqual(result.map(row => row.assignment.id), original);
    assert.equal(result.find(row => row.assignment.id === item.assignment.id).revision, 2);
    assert.equal(items.find(row => row.assignment.id === item.assignment.id).revision, 1);
  }
  const draft = { assignment: newAssignment(), revision: 0 };
  const withDraft = updateAssignmentInPlace(items, draft);
  assert.deepEqual(withDraft.slice(0, 3).map(row => row.assignment.id), original);
  assert.equal(withDraft[3].assignment.id, draft.assignment.id);
});
