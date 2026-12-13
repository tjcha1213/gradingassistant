"use client";
import type { Assignment, Submission } from "../lib/grading";
import { defaultLatePolicy, inputTimestamp, lateness, localDateInput } from "../lib/lateness";
export function DeadlineControl({ assignment: a, disabled, onChange }: { assignment: Assignment; disabled: boolean; onChange: (patch: Partial<Assignment>) => void }) {
  const policy = a.latePolicy ?? defaultLatePolicy;
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return <section className="panel deadline-control">
    <h3>Due date & late-work policy</h3>
    <fieldset disabled={disabled}>
      <label className="small-label">Assignment due date and time<input type="datetime-local" value={localDateInput(a.dueAt)} onChange={e => onChange({ dueAt: inputTimestamp(e.target.value) })} /></label>
      <p>Times are entered in {zone} and saved with an exact time zone offset. Leave blank for no deadline.</p>
      <label className="checkbox"><input type="checkbox" checked={policy.enabled} onChange={e => onChange({ latePolicy: { ...policy, enabled: e.target.checked } })} /> Apply late-work deductions</label>
      <div className="deadline-fields">
        <label>Grace period (hours)<input type="number" min={0} max={168} step={0.5} value={policy.graceHours} onChange={e => onChange({ latePolicy: { ...policy, graceHours: Math.min(168, Math.max(0, Number(e.target.value))) } })} /></label>
        <label>Deduction per late day (%)<input type="number" min={0} max={100} step={0.5} disabled={!policy.enabled} value={policy.percentPerDay} onChange={e => onChange({ latePolicy: { ...policy, percentPerDay: Math.min(100, Math.max(0, Number(e.target.value))) } })} /></label>
        <label>Maximum deduction (%)<input type="number" min={0} max={100} step={0.5} disabled={!policy.enabled} value={policy.capPercent} onChange={e => onChange({ latePolicy: { ...policy, capPercent: Math.min(100, Math.max(0, Number(e.target.value))) } })} /></label>
      </div>
      <p>A late day is each started 24-hour period after the deadline and grace period. Deductions use the rubric's total possible points, capped by this policy and the earned score. Rubric scores stay unchanged.</p>
      <p>Enter each student's actual submission time below. Upload time is never assumed to be submission time. Changes recalculate adjusted totals immediately; save the assignment to keep them.</p>
    </fieldset>
  </section>;
}
export function SubmissionTiming({ assignment: a, submission: s, disabled, onChange }: { assignment: Assignment; submission: Submission; disabled: boolean; onChange: (patch: Partial<Submission>) => void }) {
  const timing = lateness(a, s);
  return <section className="submission-timing" aria-label={`Timing and exemptions for ${s.name || s.filename}`}>
    <strong>{timing.status}</strong>
    <p>Times use {Intl.DateTimeFormat().resolvedOptions().timeZone}. Leave an unknown submission time blank.</p>
    <fieldset disabled={disabled}>
      <div className="deadline-fields">
        <label>Submitted at<input aria-label={`Submission time for ${s.name || s.filename}`} type="datetime-local" value={localDateInput(s.submittedAt)} onChange={e => onChange({ submittedAt: inputTimestamp(e.target.value) })} /></label>
        <label>Individual deadline / extension<input aria-label={`Extension for ${s.name || s.filename}`} type="datetime-local" value={localDateInput(s.extensionUntil)} onChange={e => onChange({ extensionUntil: inputTimestamp(e.target.value) })} /></label>
        <label>Exemption<select aria-label={`Exemption for ${s.name || s.filename}`} value={s.exemption ?? "none"} onChange={e => onChange({ exemption: e.target.value as Submission["exemption"] })}>
          <option value="none">None — standard policy</option><option value="late_penalty">Waive late penalty</option><option value="excused">Excused — do not grade</option>
        </select></label>
      </div>
      {(s.exemption && s.exemption !== "none" || s.extensionUntil) && <label className="small-label">Reason / note<textarea maxLength={2000} rows={2} value={s.exemptionNote ?? ""} onChange={e => onChange({ exemptionNote: e.target.value })} /></label>}
    </fieldset>
    {s.exemption === "excused" && <p>Excluded from grading and numeric export totals. Any earlier grade is retained for reference. Remove the exemption to grade again.</p>}
  </section>;
}
