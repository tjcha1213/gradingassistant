import { test } from "node:test";
import assert from "node:assert/strict";
import {
  assignmentSchema,
  validateRubric,
  validateScores,
  validateAssignment,
  total,
  possible,
  exportCSV,
  csvCell,
} from "../lib/grading.ts";
const criteria = [
  {
    id: "a",
    name: "Argument",
    description: "Clear position and explanation.",
    maxPoints: 40,
  },
  {
    id: "b",
    name: "Evidence",
    description: "Supports claims with relevant evidence.",
    maxPoints: 60,
  },
];
const scores = [
  {
    criterionId: "a",
    points: 30,
    feedback: "Expand the explanation.",
    evidence: "",
  },
  { criterionId: "b", points: 50, feedback: "Good evidence.", evidence: "" },
];
const assignment = {
  id: "test",
  title: "Policy response",
  course: "POL101",
  instructions: "Explain a policy.",
  rubricSource: "",
  exemplar: "",
  confirmed: true,
  criteria,
  submissions: [
    {
      id: "s1",
      name: '=HYPERLINK("bad")',
      studentId: "001",
      filename: "one.txt",
      text: "A sufficiently long student response.",
      status: "reviewed",
      result: {
        scores,
        summary: "Helpful, detailed\nfeedback",
        flags: [],
        model: "test",
        gradedAt: "2026-01-01",
      },
      review: scores,
    },
    {
      id: "s2",
      name: "Student two",
      studentId: "002",
      filename: "two.txt",
      text: "Another sufficiently long response.",
      status: "proposed",
      result: {
        scores,
        summary: "Draft feedback",
        flags: [],
        model: "test",
        gradedAt: "2026-01-01",
      },
    },
  ],
  sample: false,
  updatedAt: "2026-01-01",
};
test("grade totals come from criterion scores, not model-reported totals", () => {
  assert.equal(total(scores), 80);
  assert.equal(possible(criteria), 100);
  validateScores(scores, criteria);
});
test("reject omitted, duplicated, unknown, non-finite and out-of-range scores", () => {
  for (const bad of [
    scores.slice(1),
    [scores[0], scores[0]],
    [{ ...scores[0], criterionId: "c" }, scores[1]],
    [{ ...scores[0], points: NaN }, scores[1]],
    [{ ...scores[0], points: 41 }, scores[1]],
    [{ ...scores[0], points: -1 }, scores[1]],
  ])
    assert.throws(() => validateScores(bad, criteria));
});
test("rubrics need valid scoring standards", () => {
  assert.throws(() => validateRubric([]));
  assert.throws(() => validateRubric([{ ...criteria[0], description: "" }]));
  assert.throws(() => validateRubric([criteria[0], criteria[0]]));
});
test("persisted assignments validate score consistency", () => {
  validateAssignment(assignmentSchema.parse(assignment));
  assert.throws(() =>
    validateAssignment({
      ...assignment,
      submissions: [{ ...assignment.submissions[0], result: undefined }],
    }),
  );
  assert.throws(() =>
    validateAssignment({
      ...assignment,
      submissions: [assignment.submissions[0], assignment.submissions[0]],
    }),
  );
});
test("CSV defaults to reviewed records, preserves IDs, and escapes injection and quotes", () => {
  const csv = exportCSV(assignment);
  assert(csv.startsWith("\uFEFF"));
  assert(csv.includes('"001"'));
  assert(csv.includes("\"'=HYPERLINK("));
  assert(!csv.includes("Student two"));
  assert(csv.includes('"80","100","80.0"'));
  assert(exportCSV(assignment, true).includes("Student two"));
  assert.equal(csvCell('hello,"world"'), '"hello,""world"""');
  assert.equal(csvCell("\t=1+1"), '"\'\t=1+1"');
});
test("instructor scores are exported instead of the proposal", () => {
  const edited = {
    ...assignment,
    submissions: [
      {
        ...assignment.submissions[0],
        review: scores.map((s) => ({ ...s, points: 20 })),
        feedback: "Instructor feedback",
      },
    ],
  };
  assert(exportCSV(edited).includes('"40","100","40.0"'));
  assert(exportCSV(edited).includes("Instructor feedback"));
  assert.equal(total(edited.submissions[0].result.scores), 80);
});

import { imageInputSchema, imageResultSchema, rubricImageText } from "../lib/rubric-image.ts";
test("rubric screenshots reject URLs, active formats, malformed and oversized payloads", () => {
  assert(imageInputSchema.safeParse({ image: "data:image/png;base64,aGVsbG8=" }).success);
  for (const image of ["https://example.com/image.png", "data:image/svg+xml;base64,AAAA", "data:image/png;base64,<>!", "data:image/png;base64," + "A".repeat(14000000)]) {
    assert.equal(imageInputSchema.safeParse({ image }).success, false);
  }
});
test("screenshot review notes stay with the saved rubric source within its size limit", () => {
  const result = imageResultSchema.parse({ text: "Criterion: Evidence; strong: 10 points; developing: [unreadable]", warnings: ["Evidence row, developing score is blurred."] });
  assert(rubricImageText(result).includes("developing: [unreadable]"));
  assert(rubricImageText(result).includes(result.warnings[0]));
  assert(rubricImageText({ text: "x".repeat(54000), warnings: Array(10).fill("x".repeat(500)) }).length < 60000);
  assert.equal(imageResultSchema.safeParse({ text: "", warnings: [] }).success, false);
});

import { canGradeSubmission } from "../lib/grading.ts";
test("screenshot submissions require explicit transcription review; existing text submissions still grade", () => {
  const text = "A student's original response with sufficient content.";
  assert(canGradeSubmission({ text }));
  assert(!canGradeSubmission({ text, sourceKind: "screenshot" }));
  assert(!canGradeSubmission({ text, sourceKind: "screenshot", extractionReviewed: false }));
  assert(canGradeSubmission({ text, sourceKind: "screenshot", extractionReviewed: true }));
  assert(!canGradeSubmission({ text: "", sourceKind: "screenshot", extractionReviewed: true }));
  assert.equal(imageInputSchema.parse({ image: "data:image/png;base64,AAAA", purpose: "submission" }).purpose, "submission");
  assert.equal(imageInputSchema.parse({ image: "data:image/png;base64,AAAA" }).purpose, "rubric");
  assert(!imageInputSchema.safeParse({ image: "data:image/png;base64,AAAA", purpose: "grade" }).success);
});
