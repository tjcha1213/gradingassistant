import { possible, total, type Criterion, type Submission } from "../lib/grading";
export default function LatestGrade({ submission: s, criteria, compact = false }: { submission: Submission; criteria: Criterion[]; compact?: boolean }) {
  if (!s.result) return <section className="panel latest-grade"><h3>Not graded yet</h3><p>Grade this submission to see its score here.</p></section>;
  const points = total(s.result.scores), maximum = possible(criteria);
  const previous = s.gradeHistory?.at(-1);
  return <section className={compact ? "latest-grade compact" : "panel latest-grade"} aria-label={`Latest grade for ${s.name || s.filename}`} aria-live="polite">
    <div className="eyebrow">LATEST AI GRADE · {s.status === "reviewed" ? "REVIEWED" : "NEEDS REVIEW"}</div>
    <strong className="latest-grade-total">{points} <span>/ {maximum}</span></strong>
    <p>Updated {new Date(s.result.gradedAt).toLocaleString()} · Grading run {s.gradingRun ?? 1}</p>
    {previous && <p>Previous AI grade: <strong>{previous.points} / {previous.maxPoints}</strong>{previous.maxPoints === maximum && <> · Change: <strong>{points > previous.points ? "+" : ""}{Math.round((points - previous.points) * 100) / 100} points</strong></>}</p>}
    {s.error && <p role="alert"><strong>Latest grading attempt failed.</strong> This is the previous successful grade.</p>}
    {s.review && <p>Instructor-approved score: <strong>{total(s.review)} / {maximum}</strong></p>}
    {!compact && <>
      <p>{s.result.summary}</p>
      {!!s.gradeHistory?.length && <details><summary>Previous grading runs ({s.gradeHistory.length})</summary><ul>{[...s.gradeHistory].reverse().map((grade, index) => <li key={`${grade.run}-${index}`}>Run {grade.run}: <strong>{grade.points} / {grade.maxPoints}</strong> · {new Date(grade.gradedAt).toLocaleString()}</li>)}</ul><p>Up to 20 previous successful scores are retained. Earlier runs from before this feature cannot be reconstructed.</p></details>}
    </>}
  </section>;
}
