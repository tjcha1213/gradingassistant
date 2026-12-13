"use client";
import { useId } from "react";
import { defaultLeniency, leniencyDescription, leniencyLabel, type Leniency } from "../lib/leniency";
export default function LeniencyControl({ value = defaultLeniency, disabled, onChange }: { value?: Leniency; disabled: boolean; onChange: (value: Leniency) => void }) {
  const id = useId();
  return <section className="panel leniency-control">
    <div className="leniency-heading"><h3>Grading leniency</h3><label className="checkbox"><input type="checkbox" role="switch" aria-label="Enable grading leniency" checked={value.enabled} disabled={disabled} onChange={e => onChange({ ...value, enabled: e.target.checked })} /> {value.enabled ? "On" : "Off"}</label></div>
    <label htmlFor={id}>Grading approach: <strong>{value.enabled ? `${leniencyLabel(value.level)} · ${value.level}/100` : "Standard rubric grading"}</strong></label>
    <input id={id} aria-label="Grading leniency level" aria-valuetext={`${leniencyLabel(value.level)}, ${value.level} out of 100`} aria-describedby={`${id}-help`} type="range" min="0" max="100" step="1" value={value.level} disabled={disabled || !value.enabled} onChange={e => onChange({ ...value, level: Number(e.target.value) })} />
    <div className="leniency-scale" aria-hidden="true"><span>Strict</span><span>Balanced</span><span>Very lenient</span></div>
    <p id={`${id}-help`}>{value.enabled ? leniencyDescription(value.level) : "Turn on to adjust how strictly discretionary partial credit is awarded."}</p>
    <p>Applies to the next grade or regrade for this assignment. Existing scores stay unchanged until regraded. Rubric requirements and maximum points remain the same.</p>
  </section>;
}
