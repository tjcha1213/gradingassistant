"use client";
import { useState } from "react";
import { possible, type Assignment, type PerfectExample } from "../lib/grading";
import { rubricSignature } from "../lib/calibration";
import { prepareMaterial } from "../lib/material-files";
import { MATERIAL_ACCEPT, type MaterialRef } from "../lib/materials";
import MaterialPreview from "./material-preview";

export default function PerfectExamples({ assignment: a, busy, aiReady, onChange }: {
  assignment: Assignment; busy: boolean; aiReady: boolean; onChange: (examples: PerfectExample[]) => void;
}) {
  const [title, setTitle] = useState(""), [text, setText] = useState(""), [notes, setNotes] = useState("");
  const [submissionId, setSubmissionId] = useState(""), [uploading, setUploading] = useState(false), [error, setError] = useState("");
  const examples = a.perfectExamples ?? [];
  const disabled = busy || uploading || !a.confirmed || examples.length >= 4;
  function add(example: Pick<PerfectExample, "title" | "text" | "material" | "submissionId">) {
    onChange([...examples, { ...example, id: crypto.randomUUID(), notes, criteria: structuredClone(a.criteria) }]);
    setTitle(""); setText(""); setNotes(""); setSubmissionId(""); setError("");
  }
  async function upload(file: File) {
    setUploading(true); setError("");
    try {
      const bundle = await prepareMaterial(file);
      const response = await fetch("/api/materials", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ assignmentId: a.id, material: bundle }) });
      const material = await response.json() as MaterialRef & { error?: string };
      if (!response.ok) throw new Error(material.error || "Could not upload example.");
      add({ title: title.trim() || file.name, text: bundle.text.slice(0, 20000), material });
    } catch (e) { setError(e instanceof Error ? e.message : "Could not upload example."); }
    finally { setUploading(false); }
  }
  return <section className="panel instructor-reference">
    <h3>Perfect-score examples</h3>
    <p>Choose up to four works that demonstrate full credit ({possible(a.criteria)} / {possible(a.criteria)}) on this rubric. Future grading compares their quality, visuals and readable links with each student's work.</p>
    {!a.confirmed && <p role="status">Confirm your rubric before adding perfect-score examples.</p>}
    <fieldset disabled={disabled}>
      <label className="small-label">Example title (optional)<input maxLength={250} value={title} onChange={e => setTitle(e.target.value)} placeholder="Model response" /></label>
      <label className="small-label">Why this earns full credit (optional)<textarea rows={2} maxLength={4000} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Explain the qualities that meet the rubric…" /></label>
      <div className="reference-grid">
        <div>
          <label className="small-label">Upload a perfect-score example
            <input type="file" accept={MATERIAL_ACCEPT} onChange={e => { const file = e.target.files?.[0]; if (file) void upload(file); e.target.value = ""; }} />
          </label>
          <p>PDF, documents, screenshots, images, spreadsheets or text · 10 MB per file. Uploading designates the work as a full-credit reference.</p>
          <label className="small-label">Or paste exemplary work<textarea rows={4} maxLength={20000} value={text} onChange={e => setText(e.target.value)} /></label>
          <button type="button" disabled={disabled || text.trim().length < 20} onClick={() => add({ title: title.trim() || "Model response", text })}>Add text as perfect-score example</button>
        </div>
        <div>
          <label className="small-label">Select an existing submission
            <select value={submissionId} onChange={e => setSubmissionId(e.target.value)}>
              <option value="">Choose a submission…</option>
              {a.submissions.filter(s => s.material || s.text.trim().length >= 20).map(s => <option key={s.id} value={s.id}>{s.name || s.filename}{s.name && s.filename ? ` · ${s.filename}` : ""}</option>)}
            </select>
          </label>
          <button type="button" disabled={disabled || !submissionId || examples.some(e => e.submissionId === submissionId)} onClick={() => {
            const student = a.submissions.find(s => s.id === submissionId);
            if (student) add({ title: title.trim() || student.name || student.filename || "Selected work", text: student.text.slice(0, 20000), material: student.material, submissionId: student.id });
          }}>Use as perfect-score example</button>
          <p>This saves a reference copy of the selected work. Its actual grade stays unchanged, and its own reference is excluded when regrading that submission.</p>
        </div>
      </div>
    </fieldset>
    {uploading && <p role="status">Uploading example…</p>}
    {error && <p role="alert">{error}</p>}
    {examples.length === 0 && <p>No perfect-score examples added yet.</p>}
    {examples.map(example => {
      const matches = rubricSignature(example.criteria) === rubricSignature(a.criteria);
      return <article className="reference" key={example.id}>
        <h4>{example.title} · {possible(example.criteria)}/{possible(example.criteria)}</h4>
        <p><strong>{matches ? "Available for future grading" : "Inactive — rubric changed"}</strong></p>
        {!matches && <p>Remove and add this example again after checking it against the revised rubric.</p>}
        {example.notes && <p>{example.notes}</p>}
        {example.text && <details><summary>Read example text</summary><p style={{ whiteSpace: "pre-wrap" }}>{example.text}</p></details>}
        {example.material && <MaterialPreview material={example.material} aiReady={aiReady} disabled={busy || uploading} />}
        <button type="button" disabled={busy || uploading} onClick={() => onChange(examples.filter(e => e.id !== example.id))} aria-label={`Remove perfect-score example ${example.title}`}>Remove example</button>
      </article>;
    })}
    <p>Save the assignment to keep these examples. Existing grades change only when you regrade.</p>
  </section>;
}
