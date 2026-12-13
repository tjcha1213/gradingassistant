"use client";
import { useEffect, useRef, useState } from "react";
import { PencilLine } from "lucide-react";
export default function EditableAssignmentName({ title, disabled, onSave }: { title: string; disabled: boolean; onSave: (title: string) => Promise<void> }) {
  const [editing, setEditing] = useState(false), [draft, setDraft] = useState(title), [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null), pending = useRef(false), cancelled = useRef(false);
  useEffect(() => { if (editing) { input.current?.focus(); input.current?.select(); } }, [editing]);
  async function commit() {
    if (pending.current || cancelled.current) return;
    const next = draft.trim();
    if (!next) { setError("Enter an assignment name."); return; }
    if (next === title) { setEditing(false); return; }
    pending.current = true; setError("");
    try { await onSave(next); setEditing(false); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not save the name. Try again."); }
    finally { pending.current = false; }
  }
  return editing ? <span className="inline-assignment-editor">
    <input ref={input} aria-label="Edit assignment name" value={draft} maxLength={200} disabled={disabled} onChange={e => setDraft(e.target.value)} onBlur={() => void commit()} onKeyDown={e => {
      if (e.key === "Enter") { e.preventDefault(); void commit(); }
      if (e.key === "Escape") { e.preventDefault(); cancelled.current = true; setEditing(false); setError(""); }
    }} />
    <small>{error ? <span role="alert">{error}</span> : "Enter or click outside to save · Esc to cancel"}</small>
  </span> : <button className="assignment-name-button" disabled={disabled} title="Click to rename assignment" aria-label={`Rename assignment ${title}`} onClick={() => { setDraft(title); setError(""); cancelled.current = false; setEditing(true); }}>
    {title || "Untitled assignment"}<PencilLine size={16} aria-hidden="true" />
  </button>;
}
