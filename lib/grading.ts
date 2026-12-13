import { timestampSchema, latePolicySchema, lateness } from "./lateness.ts";
import { leniencySchema } from "./leniency.ts";
import { z } from "zod";
import { materialRefSchema, sourceSchema } from "./materials.ts";
export const criterionSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().min(1).max(160),
  description: z.string().min(1).max(4000),
  maxPoints: z.number().positive().max(1000),
});
export const scoreSchema = z.object({
  criterionId: z.string(),
  points: z.number().nonnegative(),
  feedback: z.string().max(8000),
  evidence: z.string().max(4000),
});
export const resultSchema = z.object({
  leniency: leniencySchema.optional(),
  scores: z.array(scoreSchema).max(20),
  summary: z.string().max(12000),
  flags: z.array(z.string().max(1000)).max(20),
  model: z.string(),
  gradedAt: z.string(),
  sources: z.array(sourceSchema).max(200).optional(),
  calibrationCount: z.number().int().min(0).max(4).optional(),
});
export const submissionSchema = z.object({
  submittedAt: timestampSchema.optional(),
  extensionUntil: timestampSchema.optional(),
  exemption: z.enum(["none", "late_penalty", "excused"]).optional(),
  exemptionNote: z.string().max(2000).optional(),
  id: z.string().min(1).max(80),
  name: z.string().max(160),
  nameSource: z.enum(["document", "filename", "unknown", "manual"]).optional(),
  nameDetectionNote: z.string().max(500).optional(),
  studentId: z.string().max(100),
  filename: z.string().max(250),
  material: materialRefSchema.optional(),
  instructorReference: z.object({
    points: z.number().nonnegative(),
    maxPoints: z.number().positive().max(10000),
    comment: z.string().max(12000),
    recordedAt: z.string(),
    criteria: z.array(criterionSchema).max(20).optional(),
  }).refine(v => v.points <= v.maxPoints, "Instructor reference exceeds its maximum.").optional(),
  sourceKind: z.literal("screenshot").optional(),
  extractionReviewed: z.boolean().optional(),
  extractionWarnings: z.array(z.string().max(500)).max(10).optional(),
  text: z.string().max(60000),
  status: z.enum(["ready", "proposed", "reviewed", "error"]),
  error: z.string().max(2000).optional(),
  result: resultSchema.optional(),
  gradingRun: z.number().int().nonnegative().optional(),
  gradeHistory: z.array(z.object({ points: z.number().nonnegative(), maxPoints: z.number().positive(), gradedAt: z.string(), leniency: leniencySchema.optional(), run: z.number().int().positive() })).max(20).optional(),
  review: z.array(scoreSchema).max(20).optional(),
  feedback: z.string().max(12000).optional(),
});
export const perfectExampleSchema = z.object({
  id: z.string().min(1).max(80),
  title: z.string().min(1).max(250),
  text: z.string().max(20000),
  notes: z.string().max(4000),
  material: materialRefSchema.optional(),
  submissionId: z.string().max(80).optional(),
  criteria: z.array(criterionSchema).min(1).max(20),
}).refine(v => !!v.material || v.text.trim().length >= 20, "Provide an original file or at least 20 characters of exemplary work.");
export type PerfectExample = z.infer<typeof perfectExampleSchema>;
export const assignmentSchema = z.object({
  dueAt: timestampSchema.optional(),
  latePolicy: latePolicySchema.optional(),
  leniency: leniencySchema.optional(),
  id: z.string().min(1).max(80),
  title: z.string().min(1).max(200),
  course: z.string().max(160),
  instructions: z.string().max(16000),
  rubricSource: z.string().max(60000),
  rubricMaterial: materialRefSchema.optional(),
  exemplarMaterial: materialRefSchema.optional(),
  exemplar: z.string().max(60000),
  perfectExamples: z.array(perfectExampleSchema).max(4).optional(),
  confirmed: z.boolean(),
  excludedCalibrationIds: z.array(z.string().max(80)).max(1000).optional(),
  calibrationSourceId: z.string().max(80).optional(),
  calibrationMode: z.enum(["automatic", "off"]).optional(),
  criteria: z.array(criterionSchema).max(20),
  submissions: z.array(submissionSchema).max(100),
  sample: z.boolean(),
  updatedAt: z.string(),
});
export type Criterion = z.infer<typeof criterionSchema>;
export type Score = z.infer<typeof scoreSchema>;
export type Result = z.infer<typeof resultSchema>;
export type Submission = z.infer<typeof submissionSchema>;
export type Assignment = z.infer<typeof assignmentSchema>;
export type SavedAssignment = { assignment: Assignment; revision: number };
export const total = (scores: Score[]) =>
  Math.round(scores.reduce((n, s) => n + s.points, 0) * 100) / 100;
export const possible = (criteria: Criterion[]) =>
  Math.round(criteria.reduce((n, c) => n + c.maxPoints, 0) * 100) / 100;
export function validateRubric(criteria: Criterion[]) {
  if (
    !criteria.length ||
    criteria.some(
      (c) =>
        !c.name.trim() ||
        !c.description.trim() ||
        !Number.isFinite(c.maxPoints) ||
        c.maxPoints <= 0,
    )
  )
    throw new Error(
      "Add a name, scoring description and positive maximum for every criterion.",
    );
  if (new Set(criteria.map((c) => c.id)).size !== criteria.length)
    throw new Error("Rubric criteria must have unique IDs.");
  if (possible(criteria) > 10000)
    throw new Error("The rubric cannot exceed 10,000 points.");
}
export function validateScores(scores: Score[], criteria: Criterion[]) {
  validateRubric(criteria);
  if (
    scores.length !== criteria.length ||
    new Set(scores.map((s) => s.criterionId)).size !== criteria.length
  )
    throw new Error("Every rubric criterion needs exactly one score.");
  for (const score of scores) {
    const c = criteria.find((c) => c.id === score.criterionId);
    if (
      !c ||
      !Number.isFinite(score.points) ||
      score.points < 0 ||
      score.points > c.maxPoints
    )
      throw new Error("A score is outside its rubric range.");
  }
}
export function validateAssignment(a: Assignment) {
  if (new Set(a.submissions.map((s) => s.id)).size !== a.submissions.length)
    throw new Error("Duplicate submission IDs.");
  if (a.confirmed) validateRubric(a.criteria);
  for (const s of a.submissions) {
    if (s.result) validateScores(s.result.scores, a.criteria);
    if (s.review) validateScores(s.review, a.criteria);
    if ((s.status === "reviewed" || s.status === "proposed") && !s.result)
      throw new Error("A scored submission needs a result.");
    if (s.status === "reviewed" && !s.review)
      throw new Error("A reviewed submission needs confirmed scores.");
  }
}
export function newAssignment(): Assignment {
  return {
    id: crypto.randomUUID(),
    title: "Untitled assignment",
    course: "",
    instructions: "",
    rubricSource: "",
    exemplar: "",
    confirmed: false,
    criteria: [],
    submissions: [],
    sample: false,
    updatedAt: new Date().toISOString(),
  };
}
export function csvCell(value: unknown) {
  let s = String(value ?? "");
  if (/^[\s]*[=+\-@]/.test(s)) s = "'" + s;
  return '"' + s.replaceAll('"', '""') + '"';
}
export function exportCSV(a: Assignment, includeDrafts = false, includeUngraded = false) {
  const header = [
    "Student",
    "Student ID",
    "File",
    "Status",
    "Total",
    "Possible",
    "Percent",
    ...a.criteria.map((c) => c.name + " / " + c.maxPoints),
    "Feedback",
    "Instructor reference score",
    "Instructor reference possible",
    "Instructor reference comment",
    "Rubric score before late deduction", "Late deduction", "Due at (UTC)", "Submitted at (UTC)", "Individual deadline (UTC)", "Lateness", "Chargeable late days", "Exemption", "Exemption note",
    ...(includeUngraded ? ["Assignment", "Course / section", "Last graded at (UTC)", "Last grading error"] : []),
  ];
  const rows = a.submissions
    .filter((s) => includeUngraded || s.exemption === "excused" || s.result && (includeDrafts || s.status === "reviewed"))
    .map((s) => {
      const scores = s.review ?? s.result?.scores ?? [];
      const raw = s.result ? total(scores) : null;
      const timing = lateness(a, s, raw, possible(a.criteria));
      const n = timing.adjustedScore;
      return [
        s.name,
        s.studentId,
        s.filename,
        s.exemption === "excused" ? "excused" : s.status,
        n ?? "",
        possible(a.criteria),
        n === null ? "" : ((n / possible(a.criteria)) * 100).toFixed(1),
        ...a.criteria.map(
          (c) => s.exemption === "excused" ? "" : scores.find((score) => score.criterionId === c.id)?.points ?? "",
        ),
        s.exemption === "excused" ? "Excused" : s.feedback ?? s.result?.summary ?? "",
        s.instructorReference?.points ?? "",
        s.instructorReference?.maxPoints ?? "",
        s.instructorReference?.comment ?? "",
        s.exemption === "excused" ? "" : raw ?? "", s.exemption === "excused" || !s.result ? "" : timing.deduction,
        a.dueAt ?? "", s.submittedAt ?? "", s.extensionUntil ?? "", timing.status, timing.daysLate,
        s.exemption ?? "none", s.exemptionNote ?? "",
        ...(includeUngraded ? [a.title, a.course, s.result?.gradedAt ?? "", s.error ?? ""] : []),
      ];
    });
  return (
    "\uFEFF" +
    [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n")
  );
}

export function canGradeSubmission(s: Submission) {
  return s.exemption !== "excused" && (!!s.material || s.text.trim().length >= 20) && (s.sourceKind !== "screenshot" || s.extractionReviewed === true);
}


export function applyGradingResult(submission: Submission, result: Result, criteria: Criterion[]): Submission {
  validateScores(result.scores, criteria);
  const run = (submission.gradingRun ?? (submission.result ? 1 : 0)) + 1;
  const history = [...(submission.gradeHistory ?? [])];
  if (submission.result) history.push({ points: total(submission.result.scores), maxPoints: possible(criteria), gradedAt: submission.result.gradedAt, leniency: submission.result.leniency, run: run - 1 });
  return { ...submission, result, gradingRun: run, gradeHistory: history.slice(-20), status: "proposed", error: undefined, review: undefined, feedback: undefined };
}


export function assignmentCSVFilename(title: string) {
  const safe = title.replace(/[<>:"/\\|?*\x00-\x1f]/g, "-").trim().replace(/\.+$/, "").slice(0, 100);
  return `${safe || "assignment"}-grading-summary.csv`;
}
