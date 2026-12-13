"use client";
import { useId } from "react";
import { defaultLeniency, leniencyDescription, leniencyLabel, leniencyLevels, leniencyStep, type Leniency } from "../lib/leniency";
export default function LeniencyControl({ value = defaultLeniency, disabled, onChange }: { value?: Leniency; disabled: boolean; onChange: (value: Leniency) => void }) {
  const id = useId();
  const step = leniencyStep(value.level);
  return <section className="panel leniency-control">
    <div className="leniency-heading"><h3>Grading leniency</h3><label className="checkbox"><input type="checkbox" role="switch" aria-label="Enable grading leniency" checked={value.enabled} disabled={disabled} onChange={e => onChange({ ...value, enabled: e.target.checked })} /> {value.enabled ? "On" : "Off"}</label></div>
    <label htmlFor={id}>Grading approach: <strong>{value.enabled ? `Level ${step} of 10 · ${leniencyLabel(value.level)}` : "Standard rubric grading"}</strong></label>
    <input id={id} aria-label="Grading leniency level" aria-valuetext={`Level ${step} of 10: ${leniencyLabel(value.level)}`} aria-describedby={`${id}-help`} type="range" min="1" max="10" step="1" value={step} disabled={disabled || !value.enabled} onChange={e => onChange({ ...value, level: Number(e.target.value) * 10 })} />
    <div className="leniency-ticks" aria-label="Choose a leniency level">
      {leniencyLevels.map((level, index) => <button key={level.label} type="button" className={value.enabled && step === index + 1 ? "selected" : ""} aria-label={`Level ${index + 1}: ${level.label}`} aria-pressed={value.enabled && step === index + 1} title={level.description} disabled={disabled || !value.enabled} onClick={() => onChange({ ...value, level: (index + 1) * 10 })}>{index + 1}</button>)}
    </div>
    <div className="leniency-scale" aria-hidden="true"><span>Strict</span><span>Balanced</span><span>Very lenient</span></div>
    <p id={`${id}-help`}>{value.enabled ? leniencyDescription(value.level) : "Turn on to adjust how strictly discretionary partial credit is awarded."}</p>
    <p>Applies to the next grade or regrade for this assignment. Existing scores stay unchanged until regraded. Rubric requirements and maximum points remain the same.</p>
  </section>;
}
