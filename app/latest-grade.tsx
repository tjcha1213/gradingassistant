import { lateness, type TimingAssignment } from "../lib/lateness";
import { leniencyLabel } from "../lib/leniency";
import { possible, total, type Criterion, type Submission } from "../lib/grading";
export default function LatestGrade({ submission: s, criteria, compact = false, timingAssignment = {} }: { submission: Submission; criteria: Criterion[]; compact?: boolean; timingAssignment?: TimingAssignment }) {
  if (s.exemption === "excused") return <section className="panel latest-grade"><h3>Excused — no grade</h3><p>{s.exemptionNote || "This submission is excluded from grading and numeric export totals."}</p></section>;
  if (!s.result) return <section className="panel latest-grade"><h3>Not graded yet</h3><p>Grade this submission to see its score here.</p></section>;
  const points = total(s.result.scores), maximum = possible(criteria);
  const rubricScore = total(s.review ?? s.result.scores);
  const timing = lateness(timingAssignment, s, rubricScore, maximum);
  const visualRubric = /chart|visual|graph|axis|axes|screenshot|image/i.test(criteria.map(c => c.name + " " + c.description).join(" "));
  const visualCoverageVerified = s.result.sources?.some(source => source.status === "included" && source.label.startsWith("STUDENT SUBMISSION"));
  const previous = s.gradeHistory?.at(-1);
  return <section className={compact ? "latest-grade compact" : "panel latest-grade"} aria-label={`Latest grade for ${s.name || s.filename}`} aria-live="polite">
    <div className="eyebrow">CURRENT GRADE · {s.status === "reviewed" ? "REVIEWED" : "NEEDS REVIEW"}</div>
    <strong className="latest-grade-total">{timing.adjustedScore ?? "Pending"} <span>/ {maximum}</span></strong>
    <p>Rubric score ({s.review ? "instructor-reviewed" : "AI proposal"}): <strong>{rubricScore} / {maximum}</strong> · Late deduction: <strong>{timing.deduction} points</strong></p>
    {(timing.dueAt || s.exemption === "late_penalty") && <p><strong>{timing.status}</strong>{timing.dueAt && <> · Due {new Date(timing.dueAt).toLocaleString()}</>}{s.submittedAt && <> · Submitted {new Date(s.submittedAt).toLocaleString()}</>}</p>}
    {timing.pending && <p>Enter the actual submission time to calculate the adjusted total. No late penalty is guessed.</p>}
    <p>Rubric graded {new Date(s.result.gradedAt).toLocaleString()} · Grading run {s.gradingRun ?? 1}</p>
    <p>Graded with: <strong>{s.result.leniency?.enabled ? `${leniencyLabel(s.result.leniency.level)} leniency (${s.result.leniency.level}/100)` : "Standard rubric grading"}</strong></p>
    {previous && <p>Previous AI rubric score: <strong>{previous.points} / {previous.maxPoints}</strong>{previous.maxPoints === maximum && <> · Change: <strong>{points > previous.points ? "+" : ""}{Math.round((points - previous.points) * 100) / 100} points</strong></>}</p>}
    {visualRubric && !visualCoverageVerified && <p role="alert"><strong>Visual coverage not verified.</strong> Regrade with accessible chart links or an original PDF/screenshots before relying on this score.</p>}
    {!compact && !!s.result.sources?.length && <p>Source coverage: {s.result.sources.filter(source => source.status === "included" || source.status === "read").length} included · {s.result.sources.filter(source => source.status === "partial").length} partial · {s.result.sources.filter(source => source.status === "unavailable").length} unavailable. See source details below.</p>}
    {s.error && <p role="alert"><strong>Latest grading attempt failed.</strong> This is the previous successful grade.</p>}
    {s.review && <p>Latest AI rubric score before instructor edits: <strong>{points} / {maximum}</strong></p>}
    {!compact && <>
      <p>{s.result.summary}</p>
      {!!s.gradeHistory?.length && <details><summary>Previous grading runs ({s.gradeHistory.length})</summary><ul>{[...s.gradeHistory].reverse().map((grade, index) => <li key={`${grade.run}-${index}`}>Run {grade.run}: <strong>{grade.points} / {grade.maxPoints}</strong> · {new Date(grade.gradedAt).toLocaleString()} · {grade.leniency?.enabled ? `${leniencyLabel(grade.leniency.level)} (${grade.leniency.level}/100)` : "Standard grading"}</li>)}</ul><p>Up to 20 previous successful scores are retained. Earlier runs from before this feature cannot be reconstructed.</p></details>}
    </>}
  </section>;
}
