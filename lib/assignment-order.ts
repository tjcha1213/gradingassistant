import type { SavedAssignment } from "./grading.ts";
// Existing assignments keep their position; new assignments are appended.
export function updateAssignmentInPlace(items: SavedAssignment[], updated: SavedAssignment): SavedAssignment[] {
  return items.some(item => item.assignment.id === updated.assignment.id)
    ? items.map(item => item.assignment.id === updated.assignment.id ? updated : item)
    : [...items, updated];
}
