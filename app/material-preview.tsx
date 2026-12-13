"use client";
import { useState } from "react";
import type { MaterialRef, SourceRecord } from "../lib/materials";
export default function MaterialPreview({ material, aiReady, disabled = false }: { material: MaterialRef; aiReady: boolean; disabled?: boolean }) {
  const [sources, setSources] = useState<SourceRecord[]>([]), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const base = `/api/materials?id=${encodeURIComponent(material.id)}`;
  async function read() {
    setBusy(true); setError("");
    try {
      const r = await fetch("/api/materials/links", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: material.id }) });
      const data = await r.json() as { error?: string; sources: SourceRecord[] }; if (!r.ok) throw new Error(data.error); setSources(data.sources);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  return <section className="material-preview">
    <strong>Original file: {material.name}</strong>
    <a href={`${base}&asset=original&download=1`}>Download original</a>
    {material.kind === "pdf" && <details><summary>View PDF pages, images and charts</summary><iframe title={`Original PDF: ${material.name}`} src={`${base}&asset=original`} style={{ width: "100%", height: 580, border: 0 }} /></details>}
    {material.kind === "image" && <a href={`${base}&asset=original`} target="_blank" rel="noreferrer"><img className="rubric-thumbnail" src={`${base}&asset=original`} alt={`Original: ${material.name}`} /></a>}
    {!!material.images && <details><summary>{material.images} {material.kind === "pdf" ? "rendered pages" : "embedded images"} supplied to the grader</summary><div className="material-images">{Array.from({ length: material.images }, (_, i) => <a key={i} href={`${base}&asset=${i}`} target="_blank" rel="noreferrer"><img loading="lazy" src={`${base}&asset=${i}`} alt={`Embedded image ${i + 1} from ${material.name}`} /></a>)}</div></details>}
    {!!material.warnings.length && <ul>{material.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>}
    {<details><summary>{material.links.length} detected links — visual links are checked during grading</summary>
      <p>Public links are inspected through OpenAI. Sign-in pages, video, interactive content and web images may need a local PDF or screenshot. Up to 10 links per file; no recursive crawling.</p>
      <ul>{material.links.map(u => <li key={u}><a href={u} target="_blank" rel="noreferrer">{u}</a></li>)}</ul>
      <button type="button" className="secondary" disabled={busy || disabled || !aiReady} onClick={() => void read()}>{busy ? "Reading linked sources…" : "Find / refresh linked sources"}</button>
      {!!sources.length && <ul>{sources.map((s, i) => <li key={i}><a href={s.url} target="_blank" rel="noreferrer">{s.label}</a> — {s.status}: {s.detail}</li>)}</ul>}
      {error && <p role="alert">{error}</p>}
    </details>}
  </section>;
}
