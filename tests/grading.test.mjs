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

import { publicUrl, extractLinks, materialContent, bundleSchema } from "../lib/materials.ts";
test("only public HTTP links are eligible; private and active URLs are excluded", () => {
  for (const url of ["file:///etc/passwd", "javascript:alert(1)", "http://127.0.0.1/a", "http://2130706433", "http://[::1]", "http://foo.local/x", "https://user:password@example.com/"]) assert.equal(publicUrl(url), null);
  assert.equal(publicUrl("https://example.com/work#page"), "https://example.com/work");
  assert.deepEqual(extractLinks("Read https://example.com/work. Again https://example.com/work"), ["https://example.com/work"]);
});
test("multimodal context sends original PDF/image and labels all embedded visuals by role", () => {
  const doc = { name: "work.pdf", kind: "pdf", original: "data:application/pdf;base64,AAAA", text: "Student text", links: [], warnings: [], images: [] };
  assert(bundleSchema.safeParse(doc).success);
  const pdf = materialContent(doc, "STUDENT SUBMISSION");
  assert.equal(pdf[1].type, "input_file"); assert.equal(pdf[1].detail, "high"); assert.equal(pdf[1].file_data, doc.original);
  const example = materialContent({ ...doc, name: "example.docx", kind: "document", images: [{ label: "word/media/image1.png", data: "data:image/png;base64,AAAA" }] }, "EXEMPLARY WORK");
  assert(example[1].text.includes("EXEMPLARY WORK")); assert.equal(example[2].type, "input_image");
  const image = materialContent({ ...doc, kind: "image", original: "data:image/png;base64,AAAA" }, "STUDENT SUBMISSION");
  assert.equal(image[1].type, "input_image");
});

test("rendered PDF pages are explicit vision inputs instead of relying on native PDF extraction", () => {
  const parts = materialContent({ name: "scan.pdf", kind: "pdf", original: "data:application/pdf;base64,AAAA", text: "", links: [], warnings: [], images: [{ label: "Page 1", data: "data:image/jpeg;base64,AAAA" }] }, "STUDENT SUBMISSION");
  assert(parts.some(p => p.type === "input_image"));
  assert(!parts.some(p => p.type === "input_file"));
  assert(parts.some(p => p.type === "input_text" && p.text.includes("Page 1")));
});

test("instructor reference grades validate independently and export without changing AI criterion scores", () => {
  const base = { id: "test", title: "Test", course: "", instructions: "", rubricSource: "", exemplar: "", confirmed: true, criteria, sample: false, updatedAt: new Date().toISOString(), submissions: [{ id: "student", name: "Student", studentId: "", filename: "work.txt", text: "Student work for testing", status: "proposed", result: { scores: criteria.map(c => ({ criterionId: c.id, points: 0, feedback: "Draft", evidence: "" })), summary: "Draft", flags: [], model: "test", gradedAt: new Date().toISOString() }, instructorReference: { points: 4.5, maxPoints: 5, comment: "Add a source note.", recordedAt: new Date().toISOString() } }] };
  const parsed = assignmentSchema.parse(base); validateAssignment(parsed);
  assert.equal(total(parsed.submissions[0].result.scores),0);
  assert(exportCSV(parsed,true).includes('"4.5","5","Add a source note."'));
  base.submissions[0].instructorReference.points = 6;
  assert.equal(assignmentSchema.safeParse(base).success,false);
});

import { calibrationExamples, rubricSignature } from "../lib/calibration.ts";
test("calibration selects instructor references only, matching the rubric snapshot and excluding self", () => {
  const ref = { points: 4, maxPoints: 5, comment: "Check axes and sources.", recordedAt: "2026-01-01", criteria };
  const make = (id, reference = ref) => ({ id, text: "Work", instructorReference: reference });
  const records = [{ id: "source", criteria, submissions: [make("one"), make("two"), make("ai-only", undefined)] }];
  delete records[0].submissions[2].instructorReference;
  assert.equal(calibrationExamples(records, criteria, "one").length, 1);
  assert.equal(calibrationExamples(records, criteria, "other").length, 2);
  assert.equal(calibrationExamples(records, criteria, "other", "different-source").length, 0);
  assert.equal(rubricSignature(criteria), rubricSignature(criteria.map(c => ({ ...c, id: c.id + "new" }))));
  assert.equal(calibrationExamples(records, criteria.map(c => ({ ...c, maxPoints: c.maxPoints + 1 }))).length, 0);
  records[0].criteria=[];
  assert.equal(calibrationExamples(records, criteria).length, 2);
});


test("removed instructor examples stay excluded before the four-reference limit without deleting grades", () => {
  const submissions = Array.from({ length: 6 }, (_, i) => ({ id: String(i), instructorReference: { points: 4, maxPoints: 5, comment: "Feedback", recordedAt: "2026-01-01", criteria } }));
  const records = [{ id: "source", criteria, submissions }];
  assert.deepEqual(calibrationExamples(records, criteria, undefined, undefined, ["0", "1"]).map(e => e.submission.id), ["2", "3", "4", "5"]);
  assert.equal(submissions[0].instructorReference.points, 4);
  const parsed = assignmentSchema.parse({ ...assignment, excludedCalibrationIds: ["0", "1"] });
  assert.deepEqual(parsed.excludedCalibrationIds, ["0", "1"]);
});


import { applyGradingResult } from "../lib/grading.ts";
test("every regrade replaces the displayed result, resets review edits and preserves score history and instructor references", () => {
  const result = (points, date) => ({ scores: criteria.map(c => ({ criterionId: c.id, points: c.maxPoints * points / 100, feedback: "Feedback", evidence: "" })), summary: "Current feedback", flags: [], model: "test", gradedAt: date });
  const original = { ...assignment.submissions[0], result: result(70, "2026-01-01"), review: scores, status: "reviewed", instructorReference: { points: 4, maxPoints: 5, comment: "Earlier assessment", recordedAt: "2026-01-01" } };
  const second = applyGradingResult(original, result(90, "2026-01-02"), criteria);
  assert.equal(total(second.result.scores), 90); assert.equal(second.review, undefined); assert.equal(second.status, "proposed"); assert.equal(second.gradingRun, 2);
  assert.equal(second.gradeHistory[0].points, 70); assert.equal(second.instructorReference.points, 4);
  const third = applyGradingResult(second, result(95, "2026-01-03"), criteria);
  assert.equal(total(third.result.scores), 95); assert.equal(third.gradingRun, 3);
  assert.deepEqual(third.gradeHistory.map(h => h.points), [70, 90]);
  assert.equal(assignmentSchema.parse({ ...assignment, submissions: [third] }).submissions[0].gradingRun, 3);
  assert.throws(() => applyGradingResult(third, result(110, "2026-01-04"), criteria));
  assert.equal(total(third.result.scores), 95);
});
