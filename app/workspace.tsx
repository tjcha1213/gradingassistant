"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Check,
  CheckCheck,
  ChevronRight,
  FileText,
  FolderOpen,
  Upload,
  Plus,
  Trash2,
  Download,
  Search,
  SlidersHorizontal,
  Sparkles,
  RotateCcw,
  ShieldCheck,
  X,
  Loader2,
  AlertCircle,
  PencilLine,
  ListChecks,
  GraduationCap,
  CircleHelp,
  Save,
  Square,
  CheckCircle2,
  MessageSquareText,
} from "lucide-react";
import {
  newAssignment,
  applyGradingResult,
  canGradeSubmission,
  possible,
  total,
  validateRubric,
  validateScores,
  exportCSV,
  assignmentCSVFilename,
  type Assignment,
  type SavedAssignment,
  type Submission,
  type Criterion,
  type Score,
  type Result,
} from "../lib/grading";
import { ACCEPT, extractFile } from "../lib/files";
import { IMAGE_ACCEPT, rubricImageText } from "../lib/rubric-image";
import { prepareMaterial, dataUrl } from "../lib/material-files";
import { MATERIAL_ACCEPT, type MaterialRef } from "../lib/materials";
import { updateAssignmentInPlace } from "../lib/assignment-order";
import { DeadlineControl, SubmissionTiming } from "./deadline-control";
import { lateness } from "../lib/lateness";
import EditableAssignmentName from "./editable-assignment-name";
import LeniencyControl from "./leniency-control";
import LatestGrade from "./latest-grade";
import PerfectExamples from "./perfect-examples";
import MaterialPreview from "./material-preview";
import { calibrationExamples } from "../lib/calibration";
import { filenameStudentName, type DetectedStudentName } from "../lib/student-names";
import { sampleAssignment } from "../lib/sample";
type Tab = "setup" | "submissions" | "review";
type WorkspacePayload = { assignments: SavedAssignment[]; aiReady: boolean };
const statusLabel = {
  ready: "Ready to grade",
  proposed: "Needs review",
  reviewed: "Reviewed",
  error: "Needs attention",
};
async function api<T>(url: string, options?: RequestInit): Promise<T> {
  const r = await fetch(url, options);
  const data = (await r.json()) as T & { error?: string };
  if (!r.ok) throw new Error(data.error || "Request failed. Please try again.");
  return data;
}
function post<T>(url: string, data: unknown, signal?: AbortSignal) {
  return api<T>(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
    signal,
  });
}
function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export default function Workspace({ displayName }: { displayName: string }) {
  const [saved, setSaved] = useState<SavedAssignment[]>([]),
    [a, setA] = useState<Assignment | null>(null),
    [tab, setTab] = useState<Tab>("setup"),
    [dirty, setDirty] = useState(false),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(""),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [aiReady, setAiReady] = useState(false),
    [filter, setFilter] = useState("all"),
    [query, setQuery] = useState(""),
    [selected, setSelected] = useState(""),
    [checkedIds, setCheckedIds] = useState<Set<string>>(new Set()),
    [progress, setProgress] = useState({ done: 0, total: 0 }),
    [settings, setSettings] = useState(false),
    [paste, setPaste] = useState(false),
    [pasteName, setPasteName] = useState(""),
    [pasteText, setPasteText] = useState(""),
    [exportDrafts, setExportDrafts] = useState(false);
  const [rubricImage, setRubricImage] = useState<{ assignmentId: string; name: string; url: string } | null>(null);
  useEffect(() => { setCheckedIds(new Set()); }, [a?.id]);
  const studentImages = useRef(new Map<string, { file: File; url: string }>());
  useEffect(() => () => { for (const image of studentImages.current.values()) URL.revokeObjectURL(image.url); }, []);
  const revision = useRef(0),
    stop = useRef(false),
    running = useRef(false),
    controller = useRef<AbortController | null>(null),
    uploadRef = useRef<HTMLInputElement>(null);
  const [reviewScores, setReviewScores] = useState<Score[]>([]),
    [reviewFeedback, setReviewFeedback] = useState(""),
    [reviewDirty, setReviewDirty] = useState(false);
  useEffect(() => {
    api<WorkspacePayload>("/api/workspace")
      .then((data) => {
        setSaved(data.assignments);
        setAiReady(data.aiReady);
        const first = data.assignments[0];
        setA(first?.assignment ?? newAssignment());
        revision.current = first?.revision ?? 0;
        setDirty(!first);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
    return () => {
      stop.current = true;
      controller.current?.abort();
    };
  }, []);
  useEffect(() => {
    const f = (e: BeforeUnloadEvent) => {
      if (dirty || reviewDirty || running.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", f);
    return () => window.removeEventListener("beforeunload", f);
  }, [dirty, reviewDirty]);
  const active = a?.submissions.find((s) => s.id === selected);
  useEffect(() => {
    setReviewScores(active?.review ?? active?.result?.scores ?? []);
    setReviewFeedback(active?.feedback ?? active?.result?.summary ?? "");
    setReviewDirty(false);
  }, [selected, active?.result, active?.review, active?.feedback]);
  function change(fn: (v: Assignment) => Assignment) {
    setA((v) => (v ? { ...fn(v), updatedAt: new Date().toISOString() } : v));
    setDirty(true);
    setNotice("");
  }
  async function persist(next: Assignment) {
    const data = await post<{ revision: number; updatedAt: string }>(
      "/api/workspace",
      { assignment: next, revision: revision.current },
    );
    revision.current = data.revision;
    next = { ...next, updatedAt: data.updatedAt };
    setSaved(items => updateAssignmentInPlace(items, { assignment: next, revision: data.revision }));
    setDirty(false);
    return next;
  }
  async function save() {
    if (!a) return;
    if (reviewDirty) {
      setError("Click Mark reviewed to apply your review edits before saving.");
      return;
    }
    setBusy("Saving");
    setError("");
    try {
      const next = await persist(a);
      setA(next);
      setNotice("Assignment saved to your private workspace.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }
  function canLeave() {
    return (
      (!dirty && !reviewDirty) ||
      window.confirm(
        "You have unsaved changes. Discard them and switch assignments?",
      )
    );
  }
  function openAssignment(item?: SavedAssignment, sample = false) {
    if (!canLeave()) return;
    const next = sample
      ? sampleAssignment()
      : (item?.assignment ?? newAssignment());
    setA(next);
    revision.current = item?.revision ?? 0;
    setDirty(!item);
    setReviewDirty(false);
    setSelected("");
    setTab(sample ? "review" : "setup");
    setError("");
    setNotice("");
    setFilter("all");
    setQuery("");
  }
  function selectSubmission(id: string) {
    if (reviewDirty && !window.confirm("Discard your unsaved review edits?"))
      return;
    setSelected(id);
    setReviewDirty(false);
    setTab("review");
  }
  function modifySubmission(id: string, fn: (s: Submission) => Submission) {
    change((v) => ({
      ...v,
      submissions: v.submissions.map((s) => (s.id === id ? fn(s) : s)),
    }));
  }
  async function importReference(file: File, key: "rubricSource" | "exemplar") {
    setBusy("Reading file");
    setError("");
    try {
      const bundle = await prepareMaterial(file);
      const material = await post<MaterialRef>("/api/materials", { assignmentId: a!.id, material: bundle });
      change(v => ({ ...v, [key === "rubricSource" ? "rubricMaterial" : "exemplarMaterial"]: material, [key]: bundle.text }));
      if (key === "rubricSource" && /\.(png|jpe?g|webp)$/i.test(file.name)) {
        if (file.size > 10 * 1024 * 1024) throw new Error("Screenshot exceeds the 10 MB limit.");
        const url = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error("Could not read this screenshot."));
          reader.readAsDataURL(file!);
        });
        if (!/^data:image\/(png|jpeg|webp);base64,/.test(url)) throw new Error("Use a PNG, JPEG or WebP screenshot.");
        const img = new Image();
        img.src = url;
        try { await img.decode(); } catch { throw new Error("This image is damaged or unsupported. Export it as PNG or JPEG."); }
        setRubricImage({ assignmentId: a!.id, name: file.name, url });
        setNotice("Screenshot ready. Click Read screenshot, then compare every criterion and score with the image.");
        return;
      }
      const text = bundle.text;
      if (key === "rubricSource") setRubricImage(null);
      change((v) => ({ ...v, [key]: text }));
      setNotice(`${file.name} is ready. Review the extracted text below.`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }
  async function readRubricScreenshot() {
    if (!a || !rubricImage || rubricImage.assignmentId !== a.id || a.confirmed) return;
    setBusy("Reading rubric screenshot");
    setError("");
    setNotice("");
    try {
      const result = await post<{ text: string; warnings: string[] }>("/api/rubric-image", { image: rubricImage.url });
      change(v => ({ ...v, rubricSource: rubricImageText(result) }));
      setNotice(result.warnings.length
        ? "Screenshot read with review notes. Resolve the marked details in the text below before drafting or confirming the rubric."
        : "Screenshot read. Compare the extracted text with the image, including every level, descriptor and point value, before drafting the rubric.");
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(""); }
  }
  async function importStudents(files: FileList | File[]) {
    if (!a) return;
    setBusy("Reading submissions");
    setError("");
    const added: Submission[] = [];
    const failures: string[] = [];
    const names = new Set(a.submissions.map((s) => s.filename));
    const batch = Array.from(files);
    if (batch.length + a.submissions.length > 100) {
      setError("Use at most 100 submissions per assignment.");
      setBusy("");
      return;
    }
    for (const file of batch) {
      if (names.has(file.name)) {
        failures.push(
          `${file.name}: duplicate filename; rename it before uploading.`,
        );
        continue;
      }
      try {
        const isScreenshot = /\.(png|jpe?g|webp)$/i.test(file.name);
        const id = crypto.randomUUID();
        const bundle = await prepareMaterial(file);
        setNotice(`Reading ${added.length + failures.length + 1} of ${batch.length}: ${file.name} — finding student name…`);
        const material = await post<MaterialRef & { studentName?: DetectedStudentName }>("/api/materials", { assignmentId: a.id, material: bundle, identifyStudent: true });
        const detectedName = material.studentName ?? filenameStudentName(file.name);
        let text = bundle.text;
        if (isScreenshot) {
          if (file.size > 10 * 1024 * 1024) throw new Error("Screenshot exceeds the 10 MB limit.");
          if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) throw new Error("Use PNG, JPEG or WebP screenshots.");
          const url = URL.createObjectURL(file);
          const img = new Image(); img.src = url;
          try { await img.decode(); } catch { URL.revokeObjectURL(url); throw new Error("This image is damaged or unsupported."); }
          studentImages.current.set(id, { file, url });
        }
        added.push({
          material,
          id,
          ...(isScreenshot ? { sourceKind: "screenshot" as const, extractionReviewed: false } : {}),
          name: detectedName.name,
          nameSource: detectedName.source,
          nameDetectionNote: detectedName.note,
          studentId: "",
          filename: file.name,
          text,
          status: "ready",
        });
        names.add(file.name);
      } catch (e) {
        failures.push(`${file.name}: ${(e as Error).message}`);
      }
    }
    change((v) => ({ ...v, submissions: [...v.submissions, ...added] }));
    setNotice(
      `${added.length} submission${added.length === 1 ? "" : "s"} imported. Check student names and IDs before grading.`,
    );
    if (failures.length) setError(failures.join("\n"));
    setBusy("");
  }
  async function readStudentScreenshots(only?: string) {
    if (!a || busy) return;
    const queue = a.submissions.filter(s => s.sourceKind === "screenshot" && (only ? s.id === only : !s.text) && (studentImages.current.has(s.id) || !!s.material));
    setBusy("Reading submission screenshots"); setError("");
    const failures: string[] = [];
    for (const [i, s] of queue.entries()) {
      setNotice(`Reading ${i + 1} of ${queue.length}: ${s.filename}`);
      try {
        const file = studentImages.current.get(s.id)?.file;
        let savedImage: Blob | undefined;
        if (!file && s.material) {
          const response = await fetch(`/api/materials?id=${encodeURIComponent(s.material.id)}&asset=original`);
          if (!response.ok) throw new Error("Could not load the saved original image.");
          savedImage = await response.blob();
        }
        const image = savedImage ? await dataUrl(savedImage) : await new Promise<string>((resolve, reject) => {
          const reader = new FileReader(); reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error("Could not read image.")); reader.readAsDataURL(file!);
        });
        const result = await post<{ text: string; warnings: string[] }>("/api/rubric-image", { image, purpose: "submission" });
        modifySubmission(s.id, v => ({ ...v, text: result.text, extractionWarnings: result.warnings, extractionReviewed: false, result: undefined, review: undefined, feedback: undefined, error: undefined, status: "ready" }));
      } catch (e) {
        failures.push(`${s.filename}: ${(e as Error).message}`);
      }
    }
    setBusy(""); setNotice("Compare each transcription with its screenshot and confirm it before grading. Save changes to retain the text.");
    if (failures.length) setError(failures.join("\n"));
  }
  async function replaceOriginal(file: File, submission: Submission) {
    if (!a || busy) return;
    if (submission.result && !window.confirm("Replacing the original clears this submission’s grade and review edits. Continue?")) return;
    setBusy("Reading original file"); setError("");
    try {
      const bundle = await prepareMaterial(file);
      const material = await post<MaterialRef>("/api/materials", { assignmentId: a.id, material: bundle });
      modifySubmission(submission.id, v => ({ ...v, material, filename: file.name, text: bundle.text, sourceKind: bundle.kind === "image" ? "screenshot" : undefined, extractionReviewed: false, extractionWarnings: [], result: undefined, review: undefined, feedback: undefined, error: undefined, status: "ready" }));
      const previous = studentImages.current.get(submission.id); if (previous) URL.revokeObjectURL(previous.url); studentImages.current.delete(submission.id);
      setNotice("Original attached. Review the file and save changes before grading.");
    } catch (e) { setError((e as Error).message); } finally { setBusy(""); }
  }
  async function draftRubric() {
    if (!a) return;
    setBusy("Drafting rubric");
    setError("");
    try {
      const data = await post<{ criteria: Criterion[] }>("/api/ai", {
        action: "rubric",
        instructions: a.instructions,
        source: a.rubricSource,
        exemplar: a.exemplar,
        rubricMaterialId: a.rubricMaterial?.id,
        exemplarMaterialId: a.exemplarMaterial?.id,
      });
      change((v) => ({ ...v, criteria: data.criteria, confirmed: false }));
      setNotice(
        "Rubric draft created. Check every criterion and point value, then confirm it.",
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }
  function confirmRubric() {
    if (!a) return;
    try {
      validateRubric(a.criteria);
      change((v) => ({ ...v, confirmed: true }));
      setNotice("Rubric confirmed. You’re ready to add student submissions.");
      setTab("submissions");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  function reviseRubric() {
    if (!a) return;
    if (
      a.submissions.some((s) => s.result) &&
      !window.confirm(
        "Revising the grading standard clears all grades and review edits for this assignment. Continue?",
      )
    )
      return;
    change((v) => ({
      ...v,
      confirmed: false,
      submissions: v.submissions.map((s) => ({
        ...s,
        status: "ready",
        result: undefined,
        review: undefined,
        feedback: undefined,
        error: undefined,
      })),
    }));
    setSelected("");
    setTab("setup");
  }
  async function gradeBatch(only?: string, regrade = false, scope?: string[]) {
    if (!a || running.current) return;
    try {
      validateRubric(a.criteria);
      if (!a.confirmed) throw new Error("Confirm your rubric before grading.");
      if (!aiReady)
        throw new Error("Connect the AI service before generating grades.");
    } catch (e) {
      setError((e as Error).message);
      return;
    }
    const queue = a.submissions.filter((s) =>
      (!scope || scope.includes(s.id)) && canGradeSubmission(s) && (only ? s.id === only : regrade ? !!s.result : !s.result),
    );
    if (!queue.length) return;
    const isRegrade = queue.some(s => !!s.result);
    if (isRegrade && !window.confirm(
      only
        ? "Regrade this submission? A successful regrade replaces its current score, feedback and review edits with a new draft. Instructor reference grades are preserved. If regrading fails, the existing grade is kept."
        : `Regrade ${scope ? "the selected" : "all"} ${queue.length} previously graded submissions${scope ? "" : " in this assignment"}, including reviewed grades? Successful regrades replace scores, feedback and review edits with new drafts. Instructor reference grades are preserved. ${scope ? "Only checked submissions will be processed." : "Filters do not limit this batch."} Failed or stopped submissions keep their existing grades.`,
    )) return;
    running.current = true;
    stop.current = false;
    setBusy(isRegrade ? "Regrading" : "Grading");
    setProgress({ done: 0, total: queue.length });
    setError("");
    let current = a;
    let completed = 0;
    const updatedScores: string[] = [];
    try {
      current = await persist(current);
      for (const item of queue) {
        if (stop.current) break;
        controller.current = new AbortController();
        setNotice(`${isRegrade ? "Regrading" : "Grading"} ${item.name || item.filename}…`);
        let next: Submission;
        try {
          const result = (await post<Result>(
            "/api/ai",
            {
              action: "grade",
              submissionId: item.id,
              exemption: item.exemption,
              leniency: current.leniency,
              calibrationMode: current.calibrationMode ?? "automatic",
              calibrationSourceId: current.calibrationSourceId,
              excludedCalibrationIds: current.excludedCalibrationIds,
              instructions: current.instructions,
              criteria: current.criteria,
              exemplar: current.exemplar,
              perfectExamples: current.perfectExamples,
              text: item.text,
              materialId: item.material?.id,
              rubricMaterialId: current.rubricMaterial?.id,
              exemplarMaterialId: current.exemplarMaterial?.id,
            },
            controller.current.signal,
          )) as Result;
          next = applyGradingResult(item, result, current.criteria);
          updatedScores.push(`${item.name || item.filename}: ${total(result.scores)}/${possible(current.criteria)}`);
          setNotice(`${item.name || item.filename}: ${total(result.scores)} / ${possible(current.criteria)} — latest grade updated.`);
        } catch (e) {
          if (stop.current) break;
          next = {
            ...item,
            error: (e as Error).message,
            status: item.result ? item.status : "error",
          };
        }
        current = {
          ...current,
          submissions: current.submissions.map((s) =>
            s.id === next.id ? next : s,
          ),
        };
        setA(current);
        setDirty(true);
        current = await persist(current);
        setA(current);
        completed++;
        setProgress({ done: completed, total: queue.length });
      }
      const failed = current.submissions.filter((s) => s.error).length;
      setNotice(
        `${stop.current ? "Grading stopped. " : ""}${completed} of ${queue.length} processed. ${updatedScores.length ? `Updated scores: ${updatedScores.join("; ")}.` : "No new scores saved."}${failed ? ` ${failed} need attention.` : " Review the proposed grades before exporting."}`,
      );
      if (queue[0]) setSelected(queue[0].id);
      setTab("review");
    } catch (e) {
      setError(
        (e as Error).message +
          " The current result remains on screen; save or export a backup before leaving.",
      );
    } finally {
      setBusy("");
      running.current = false;
      controller.current = null;
    }
  }
  function approveReview() {
    if (!a || !active?.result || active.exemption === "excused") return;
    try {
      validateScores(reviewScores, a.criteria);
      const next = {
        ...a,
        submissions: a.submissions.map((s) =>
          s.id === selected
            ? {
                ...s,
                review: reviewScores,
                feedback: reviewFeedback,
                status: "reviewed" as const,
              }
            : s,
        ),
      };
      setA(next);
      setDirty(true);
      setReviewDirty(false);
      setNotice("Review recorded. Save changes to keep it in your workspace.");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  function manualGrade(s: Submission) {
    if (!a || !a.confirmed) return;
    const result: Result = {
      scores: a.criteria.map((c) => ({
        criterionId: c.id,
        points: 0,
        feedback: "",
        evidence: "",
      })),
      summary: "",
      flags: [
        "Manual assessment: enter criterion scores and feedback before marking reviewed.",
      ],
      model: "Instructor assessment",
      gradedAt: new Date().toISOString(),
    };
    modifySubmission(s.id, (v) => ({ ...v, result, status: "proposed" }));
    selectSubmission(s.id);
  }
  function downloadAssignmentSummary(assignment: Assignment) {
    if (assignment.id === a?.id && reviewDirty) {
      setError("Click Mark reviewed to apply your review edits before downloading this assignment's summary.");
      return;
    }
    download(assignmentCSVFilename(assignment.title), exportCSV(assignment, true, true), "text/csv;charset=utf-8");
    setNotice(`Downloaded grading summary for “${assignment.title}”. Includes all ${assignment.submissions.length} submissions; unreviewed grades are marked proposed and ungraded/excused scores are blank.`);
  }
  async function renameAssignment(id: string, title: string) {
    const stored = saved.find(row => row.assignment.id === id);
    const current = a?.id === id;
    const base = stored?.assignment ?? (current ? a : null);
    if (!base) throw new Error("Assignment no longer exists. Reload the workspace.");
    setBusy("Renaming"); setError("");
    try {
      const next = { ...base, title };
      const data = await post<{ revision: number; updatedAt: string }>("/api/workspace", { assignment: next, revision: stored?.revision ?? 0 });
      const updated = { ...next, updatedAt: data.updatedAt };
      setSaved(rows => updateAssignmentInPlace(rows, { assignment: updated, revision: data.revision }));
      if (current) {
        setA(value => value?.id === id ? { ...value, title, updatedAt: data.updatedAt } : value);
        revision.current = data.revision;
        if (!stored) setDirty(false);
      }
      setNotice(`Renamed assignment to “${title}”.`);
    } finally { setBusy(""); }
  }
  function editAssignment(item?: SavedAssignment) {
    if (item && item.assignment.id !== a?.id) openAssignment(item);
    else setTab("setup");
    setTimeout(() => document.getElementById("assignment-title")?.focus(), 0);
  }
  async function deleteAssignment(item?: SavedAssignment) {
    const target = item?.assignment ?? a;
    if (!target || !window.confirm(`Permanently delete “${target.title}”, including its rubric, examples, ${target.submissions.length} submissions, uploaded files and grades? This cannot be undone.`)) return;
    setBusy("Deleting"); setError("");
    try {
      await api("/api/workspace", {
        method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: target.id }),
      });
      const remaining = saved.filter(row => row.assignment.id !== target.id);
      setSaved(remaining);
      if (a?.id === target.id) {
        const next = remaining[0];
        setA(next?.assignment ?? newAssignment());
        revision.current = next?.revision ?? 0;
        setDirty(!next); setReviewDirty(false); setSelected(""); setTab("setup"); setFilter("all"); setQuery("");
      }
      setSettings(false);
      setNotice(`Deleted “${target.title}”. Other assignments are unchanged.`);
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(""); }
  }
  if (loading)
    return (
      <div className="loading-screen">
        <Loader2 className="spin" />
        <h1>Opening your workspace</h1>
      </div>
    );
  if (!a)
    return (
      <div className="loading-screen">
        <AlertCircle />
        <h1>Workspace unavailable</h1>
        <p>{error}</p>
        <button onClick={() => location.reload()}>Try again</button>
      </div>
    );
  const reviewed = a.submissions.filter((s) => s.exemption !== "excused" && s.status === "reviewed").length,
    proposed = a.submissions.filter((s) => s.exemption !== "excused" && s.status === "proposed").length;
  const visible = a.submissions.filter(
    (s) =>
      (filter === "all" || (s.exemption === "excused" ? filter === "excused" : s.status === filter)) &&
      `${s.name} ${s.studentId} ${s.filename}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  const checkedSubmissions = a.submissions.filter(s => checkedIds.has(s.id));
  const selectedReady = checkedSubmissions.filter(s => !s.result && canGradeSubmission(s)).length;
  const selectedGraded = checkedSubmissions.filter(s => !!s.result && canGradeSubmission(s)).length;
  function toggleChecked(id: string, checked: boolean) {
    setCheckedIds(ids => { const next = new Set(ids); if (checked) next.add(id); else next.delete(id); return next; });
  }
  function selectionControls(items: Submission[]) {
    const count = items.filter(s => checkedIds.has(s.id)).length;
    return <div className="selection-controls">
      <label className="checkbox"><input type="checkbox" aria-label="Select all visible submissions" disabled={!!busy || !items.length} checked={!!items.length && count === items.length} ref={input => { if (input) input.indeterminate = count > 0 && count < items.length; }} onChange={e => { const checked = e.target.checked; setCheckedIds(ids => { const next = new Set(ids); for (const s of items) { if (checked) next.add(s.id); else next.delete(s.id); } return next; }); }} /> Select all shown</label>
      <span>{checkedSubmissions.length} selected{checkedSubmissions.length > count ? ` (${checkedSubmissions.length - count} hidden by filters)` : ""}</span>
      <span className="muted">{selectedReady} ready to grade · {selectedGraded} ready to regrade</span>
      {checkedSubmissions.length > selectedReady + selectedGraded && <span className="muted">{checkedSubmissions.length - selectedReady - selectedGraded} need readable content or screenshot review first</span>}
      <button className="secondary" disabled={!!busy || !aiReady || !a?.confirmed || !selectedReady} onClick={() => void gradeBatch(undefined, false, checkedSubmissions.map(s => s.id))}>Grade selected ({checkedSubmissions.length})</button>
      <button className="primary" disabled={!!busy || !aiReady || !a?.confirmed || !selectedGraded} onClick={() => void gradeBatch(undefined, true, checkedSubmissions.map(s => s.id))}><RotateCcw size={16} /> Regrade selected ({checkedSubmissions.length})</button>
      <button className="text-button" disabled={!!busy || !checkedSubmissions.length} onClick={() => setCheckedIds(new Set())}>Clear selection</button>
    </div>;
  }
  const calibrationAssignments = [a, ...saved.map(r => r.assignment).filter(item => item.id !== a.id)];
  const matchingCalibration = a.calibrationMode === "off" ? [] : calibrationExamples(calibrationAssignments, a.criteria, undefined, a.calibrationSourceId, a.excludedCalibrationIds);
  const referenceAssignments = calibrationAssignments.filter(item => item.submissions.some(s => s.instructorReference));
  const chosenCalibration = referenceAssignments.find(item => item.id === a.calibrationSourceId);
  const scoreTotal = active?.result ? total(reviewScores) : 0;
  const addCriterion = () =>
    change((v) => ({
      ...v,
      criteria: [
        ...v.criteria,
        { id: crypto.randomUUID(), name: "", description: "", maxPoints: 10 },
      ],
    }));
  function editCriterion(
    id: string,
    field: keyof Criterion,
    value: string | number,
  ) {
    change((v) => ({
      ...v,
      criteria: v.criteria.map((c) =>
        c.id === id ? { ...c, [field]: value } : c,
      ),
    }));
  }
  return (
    <div className="app-layout">
      <aside className="sidebar">
        <a className="brand" href="/">
          <span className="brand-icon">
            <BookOpen size={23} />
          </span>
          <span>
            Grading<span className="brand-sub">ASSISTANT</span>
          </span>
        </a>
        <div className="workspace-label">TEACHING WORKSPACE</div>
        <button className="nav-item current" onClick={() => setTab("setup")}>
          <FolderOpen size={19} /> Assignments{" "}
          <span className="count">{saved.length}</span>
        </button>
        <button className="nav-item" onClick={() => setSettings(true)}>
          <SlidersHorizontal size={19} /> Workspace settings
        </button>
        <Link
          className="nav-item"
          href="/refine"
          aria-label="Open text refiner"
          onClick={(event) => {
            if (!canLeave()) event.preventDefault();
          }}
        >
          <MessageSquareText size={19} /> Text refiner
        </Link>
        <div className="sidebar-section">
          <span>YOUR ASSIGNMENTS</span>
          <button
            className="icon"
            aria-label="New assignment"
            disabled={!!busy}
            onClick={() => openAssignment()}
          >
            <Plus size={17} />
          </button>
        </div>
        <div className="assignment-nav">
          {saved.length ? (
            saved.map((item) => (
              <button
                key={item.assignment.id}
                disabled={!!busy}
                className={item.assignment.id === a.id ? "selected" : ""}
                onClick={() => openAssignment(item)}
              >
                <FileText size={16} />
                <span>
                  {item.assignment.title}
                  <small>
                    {item.assignment.course || "No course assigned"}
                  </small>
                </span>
              </button>
            ))
          ) : (
            <p className="muted">Your saved assignments will appear here.</p>
          )}
        </div>
        <div className="sidebar-bottom">
          <div className="example-box">
            <Sparkles size={21} />
            <strong>See a complete example</strong>
            <p>Explore a rubric, submissions, and reviewable grades.</p>
            <button
              disabled={!!busy}
              onClick={() => openAssignment(undefined, true)}
            >
              Open example
            </button>
          </div>
          <div className="user">
            <span className="avatar">
              {displayName.slice(0, 1).toUpperCase()}
            </span>
            <div>
              <strong>{displayName}</strong>
              <small>Private workspace</small>
            </div>
            <ShieldCheck size={17} />
          </div>
        </div>
      </aside>
      <main>
        <header className="topbar">
          <div className="breadcrumb">
            Workspace <ChevronRight size={14} /> <strong>Assignments</strong>
          </div>
          <div className="topbar-actions">
            <span className={"connection " + (aiReady ? "online" : "")}>
              <i />
              {aiReady ? "AI connected" : "AI setup pending"}
            </span>
            <button
              className="secondary"
              disabled={!!busy}
              onClick={() => openAssignment()}
            >
              <Plus size={16} /> New assignment
            </button>
          </div>
        </header>
        <div className="workspace">
          <div className="page-heading">
            <div>
              <div className="eyebrow">
                YOUR GRADING, WITH A SECOND SET OF EYES
              </div>
              <h1>
                <EditableAssignmentName key={a.id} title={a.title} disabled={!!busy} onSave={title => renameAssignment(a.id, title)} />
              </h1>
              <p>
                One standard for every submission. Your judgment on every grade.
              </p>
            </div>
            <div className="save-actions">
              <span className={dirty ? "unsaved" : "muted"}>
                {dirty ? "Unsaved changes" : "All changes saved"}
              </span>
              <button
                className="primary"
                disabled={!!busy || !dirty}
                onClick={save}
              >
                <Save size={16} />
                {busy === "Saving" ? "Saving…" : "Save changes"}
              </button>
            </div>
          </div>
          {a.sample && (
            <div className="sample-banner">
              <Sparkles size={17} /> Example assignment · Fictional students and
              illustrative scores.
            </div>
          )}
          <details className="panel assignment-manager" open>
            <summary>Manage assignments · {saved.length} saved</summary>
            <div className="assignment-manager-heading">
              <p>Create separate assignments with their own rubric, examples, submissions and grading settings.</p>
              <button className="secondary" disabled={!!busy} onClick={() => openAssignment()}><Plus size={16} /> Create assignment</button>
            </div>
            <div className="assignment-cards">
              {updateAssignmentInPlace(saved, { assignment: a, revision: revision.current }).map(item => {
                const current = item.assignment.id === a.id;
                return <article className={"assignment-card " + (current ? "current" : "")} key={item.assignment.id}>
                  <button type="button" className="assignment-card-open" aria-label={`Open assignment ${item.assignment.title}`} aria-current={current ? "page" : undefined} disabled={!!busy} onClick={() => { if (current) setTab("setup"); else openAssignment(item); }} />
                  <h3><EditableAssignmentName title={item.assignment.title} disabled={!!busy} onSave={title => renameAssignment(item.assignment.id, title)} /></h3>
                  <p>{item.assignment.course || "No course / section"}</p>
                  <p>{item.assignment.submissions.length} submissions · {item.assignment.criteria.length} criteria</p>
                  <small>{current ? (dirty ? "Current assignment · Unsaved changes" : "Current assignment") : "Saved assignment"}</small>
                  <div className="assignment-card-actions">
                    <button className="secondary" disabled={!!busy} aria-label={`Edit assignment ${item.assignment.title}`} onClick={() => editAssignment(item)}><PencilLine size={15} /> Edit</button>
                    <button className="secondary" disabled={!!busy} aria-label={`Download grading CSV for ${item.assignment.title}`} title="Includes all submissions, with draft grades labeled and ungraded scores left blank" onClick={() => downloadAssignmentSummary(item.assignment)}><Download size={15} /> Download grading CSV</button>
                    <button className="secondary danger" disabled={!!busy} aria-label={`Delete assignment ${item.assignment.title}`} onClick={() => void deleteAssignment(item)}><Trash2 size={15} /> Delete</button>
                  </div>
                </article>;
              })}
            </div>
          </details>
          <label className="mobile-assignment-picker">
            Assignment
            <select
              disabled={!!busy}
              value={a.id}
              onChange={(e) =>
                openAssignment(
                  saved.find((item) => item.assignment.id === e.target.value),
                )
              }
            >
              {!saved.some((item) => item.assignment.id === a.id) && (
                <option value={a.id}>{a.title} (unsaved)</option>
              )}
              {saved.map((item) => (
                <option key={item.assignment.id} value={item.assignment.id}>
                  {item.assignment.title}
                </option>
              ))}
            </select>
          </label>
          <div className="metrics">
            <div>
              <span className="metric-icon">
                <FileText />
              </span>
              <section>
                <strong>{a.submissions.length}</strong>
                <span>Submissions</span>
              </section>
            </div>
            <div>
              <span className="metric-icon gold">
                <PencilLine />
              </span>
              <section>
                <strong>{proposed}</strong>
                <span>Awaiting review</span>
              </section>
            </div>
            <div>
              <span className="metric-icon mint">
                <CheckCheck />
              </span>
              <section>
                <strong>{reviewed}</strong>
                <span>Reviewed</span>
              </section>
            </div>
            <div>
              <span className="metric-icon lilac">
                <ListChecks />
              </span>
              <section>
                <strong>
                  {possible(a.criteria) || "—"}
                  <small>{a.criteria.length ? " pts" : ""}</small>
                </strong>
                <span>Rubric total</span>
              </section>
            </div>
          </div>
          <nav className="tabs" aria-label="Grading workflow">
            {(
              [
                ["setup", "Assignment & rubric", ListChecks],
                ["submissions", "Student submissions", Upload],
                ["review", "Review & export", CheckCheck],
              ] as const
            ).map(([key, label, Icon]) => (
              <button
                key={key}
                aria-current={tab === key ? "page" : undefined}
                onClick={() => setTab(key)}
              >
                <Icon size={18} />
                {label}
                {key === "submissions" && a.submissions.length > 0 && (
                  <span>{a.submissions.length}</span>
                )}
              </button>
            ))}
          </nav>
          {error && (
            <div className="alert error" role="alert">
              <AlertCircle size={20} />
              <p>{error}</p>
              <button
                className="icon"
                aria-label="Dismiss error"
                onClick={() => setError("")}
              >
                <X size={17} />
              </button>
            </div>
          )}
          {notice && (
            <div className="alert success" role="status">
              <CheckCircle2 size={19} />
              <p>{notice}</p>
            </div>
          )}
          {busy && (
            <div className="busy" role="status">
              <Loader2 className="spin" size={18} />
              {busy}
              {busy === "Grading" && (
                <>
                  <progress value={progress.done} max={progress.total} />
                  <span>
                    {progress.done} / {progress.total}
                  </span>
                  <button
                    className="secondary"
                    onClick={() => {
                      stop.current = true;
                      controller.current?.abort();
                    }}
                  >
                    <Square size={13} /> Stop
                  </button>
                </>
              )}
            </div>
          )}
          {tab === "setup" && (
            <div className="setup-grid">
              <div className="setup-main">
                <section className="panel">
                  <div className="section-heading">
                    <span className="section-icon">
                      <GraduationCap size={22} />
                    </span>
                    <div>
                      <h2>The assignment</h2>
                      <p>Give the grading standard its context.</p>
                    </div>
                  </div>
                  <fieldset disabled={!!busy}>
                    <div className="two-fields">
                      <label>
                        Assignment title
                        <input
                          id="assignment-title"
                          maxLength={200}
                          value={a.title}
                          onChange={(e) =>
                            change((v) => ({ ...v, title: e.target.value }))
                          }
                        />
                      </label>
                      <label>
                        Course / section
                        <input
                          placeholder="e.g. ECON 101 · Section B"
                          maxLength={160}
                          value={a.course}
                          onChange={(e) =>
                            change((v) => ({ ...v, course: e.target.value }))
                          }
                        />
                      </label>
                    </div>
                    <label>
                      Assignment instructions
                      <textarea
                        disabled={a.confirmed}
                        rows={4}
                        maxLength={16000}
                        placeholder="What were students asked to do? Include the prompt, requirements, and relevant context."
                        value={a.instructions}
                        onChange={(e) =>
                          change((v) => ({
                            ...v,
                            instructions: e.target.value,
                          }))
                        }
                      />
                    </label>
                  </fieldset>
                  {a.confirmed && <p>Title and course can be edited anytime. To change instructions or scoring criteria, <button className="text-button" disabled={!!busy} onClick={reviseRubric}>Revise rubric</button>.</p>}
                </section>
                <section className="panel">
                  <div className="section-heading">
                    <span className="section-icon">
                      <ListChecks size={22} />
                    </span>
                    <div>
                      <h2>Define your grading standard</h2>
                      <p>Start with a rubric, exemplary work, or both.</p>
                    </div>
                    {a.confirmed && (
                      <span className="badge reviewed">
                        <Check size={13} /> Confirmed
                      </span>
                    )}
                  </div>
                  <fieldset disabled={!!busy || a.confirmed}>
                    <div className="reference-grid">
                      {(
                        [
                          [
                            "rubricSource",
                            "Assignment rubric",
                            "Criteria, performance levels, and point values.",
                          ],
                          [
                            "exemplar",
                            "Exemplary work",
                            "A model response to anchor expectations.",
                          ],
                        ] as const
                      ).map(([key, title, help]) => (
                        <div className="reference" key={key}>
                          <h3>
                            {title}
                            <span>
                              {key === "exemplar" ? "Optional" : "Recommended"}
                            </span>
                          </h3>
                          <label
                            className="drop-zone"
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={(e) => {
                              e.preventDefault();
                              if (
                                !busy &&
                                !a.confirmed &&
                                e.dataTransfer.files[0]
                              )
                                void importReference(
                                  e.dataTransfer.files[0],
                                  key,
                                );
                            }}
                          >
                            <Upload size={24} />
                            <strong>Click to upload or drop a file</strong>
                            <span>PDF, DOCX, PPTX, XLSX, images, text, HTML or code · up to 10 MB</span>
                            <input
                              type="file"
                              accept={MATERIAL_ACCEPT}
                              aria-label={`Upload ${title.toLowerCase()}`}
                              onChange={(e) => {
                                if (e.target.files?.[0])
                                  void importReference(e.target.files[0], key);
                                e.target.value = "";
                              }}
                            />
                          </label>
                          {key === "rubricSource" && <p className="screenshot-help">For screenshots, include the complete rubric with readable text and all column headers. Reading sends the image to OpenAI; review the result before grading.</p>}
                          {key === "rubricSource" && rubricImage?.assignmentId === a.id && (
                            <div className="screenshot-review">
                              <strong>{rubricImage.name}</strong>
                              <img className="rubric-thumbnail" src={rubricImage.url} alt="Uploaded rubric screenshot for comparison with extracted text" />
                              <details>
                                <summary>Inspect at original size</summary>
                                <div className="rubric-image-scroll"><img src={rubricImage.url} alt="Full resolution rubric screenshot" /></div>
                              </details>
                              <button type="button" className="primary" disabled={!!busy || !aiReady} onClick={() => void readRubricScreenshot()}>Read screenshot</button>
                              <button type="button" onClick={() => setRubricImage(null)}>Remove screenshot</button>
                              <p>{aiReady ? "Reading replaces the source text below. Check every row, level and score after reading." : "AI connection required to read screenshots automatically. You can transcribe the image below for now."} The original image is stored privately; save the assignment to retain its file reference and extracted text.</p>
                            </div>
                          )}
                          {(key === "rubricSource" ? a.rubricMaterial : a.exemplarMaterial) && <MaterialPreview key={(key === "rubricSource" ? a.rubricMaterial : a.exemplarMaterial)!.id} material={(key === "rubricSource" ? a.rubricMaterial : a.exemplarMaterial)!} aiReady={aiReady} disabled={!!busy} />}
                          <label className="small-label">
                            {help}
                            <textarea
                              rows={5}
                              maxLength={60000}
                              value={a[key]}
                              placeholder="Or paste the text here…"
                              onChange={(e) =>
                                change((v) => ({ ...v, [key]: e.target.value }))
                              }
                            />
                          </label>
                        </div>
                      ))}
                    </div>
                    <div className="standard-actions">
                      <button
                        className="primary"
                        disabled={
                          !aiReady ||
                          (!a.rubricSource.trim() && !a.exemplar.trim() && !a.rubricMaterial && !a.exemplarMaterial)
                        }
                        onClick={draftRubric}
                      >
                        <Sparkles size={17} /> Draft criteria with AI
                      </button>
                      <span className="muted">
                        Or add criteria manually below.
                      </span>
                    </div>
                  </fieldset>
                  {!aiReady && (
                    <div className="inline-note">
                      <CircleHelp size={17} />
                      <span>
                        AI setup is pending. You can still build a rubric
                        manually and prepare submissions.
                      </span>
                    </div>
                  )}
                  <div className="rubric-heading">
                    <h3>Scoring criteria</h3>
                    <span>{possible(a.criteria)} total points</span>
                  </div>
                  <fieldset disabled={!!busy || a.confirmed}>
                    {a.criteria.length ? (
                      <div className="criteria-list">
                        {a.criteria.map((c, i) => (
                          <article className="criterion-editor" key={c.id}>
                            <span className="criterion-number">{i + 1}</span>
                            <div>
                              <div className="criterion-top">
                                <label className="grow">
                                  Criterion
                                  <input
                                    aria-label={`Criterion ${i + 1} name`}
                                    maxLength={160}
                                    placeholder="e.g. Evidence & analysis"
                                    value={c.name}
                                    onChange={(e) =>
                                      editCriterion(
                                        c.id,
                                        "name",
                                        e.target.value,
                                      )
                                    }
                                  />
                                </label>
                                <label className="points-field">
                                  Points
                                  <input
                                    aria-label={`Criterion ${i + 1} maximum points`}
                                    type="number"
                                    min={0.5}
                                    max={1000}
                                    step={0.5}
                                    value={c.maxPoints}
                                    onChange={(e) =>
                                      editCriterion(
                                        c.id,
                                        "maxPoints",
                                        Number(e.target.value),
                                      )
                                    }
                                  />
                                </label>
                                <button
                                  className="icon danger"
                                  aria-label={`Remove criterion ${i + 1}`}
                                  onClick={() =>
                                    change((v) => ({
                                      ...v,
                                      criteria: v.criteria.filter(
                                        (x) => x.id !== c.id,
                                      ),
                                    }))
                                  }
                                >
                                  <Trash2 size={17} />
                                </button>
                              </div>
                              <label>
                                Scoring guidance
                                <textarea
                                  rows={3}
                                  maxLength={4000}
                                  placeholder="Describe full, partial, and minimal credit."
                                  value={c.description}
                                  onChange={(e) =>
                                    editCriterion(
                                      c.id,
                                      "description",
                                      e.target.value,
                                    )
                                  }
                                />
                              </label>
                            </div>
                          </article>
                        ))}
                      </div>
                    ) : (
                      <div className="empty-criteria">
                        <ListChecks size={26} />
                        <p>Your criteria will appear here.</p>
                        <span>
                          Clear descriptions make grading more consistent.
                        </span>
                      </div>
                    )}
                    <button
                      className="text-button"
                      disabled={a.criteria.length >= 20}
                      onClick={addCriterion}
                    >
                      <Plus size={17} /> Add criterion
                    </button>
                  </fieldset>
                  <div className="panel-footer">
                    {a.confirmed ? (
                      <>
                        <span className="confirmed-note">
                          <ShieldCheck size={17} /> This rubric is the standard
                          for every submission.
                        </span>
                        <button
                          className="secondary"
                          disabled={!!busy}
                          onClick={reviseRubric}
                        >
                          Revise rubric
                        </button>
                      </>
                    ) : (
                      <>
                        <span>Review all criteria before continuing.</span>
                        <button
                          className="primary"
                          disabled={!!busy || !a.criteria.length}
                          onClick={confirmRubric}
                        >
                          <Check size={17} /> Confirm rubric
                        </button>
                      </>
                    )}
                  </div>
                </section>
                {(a.exemplar.trim() || a.exemplarMaterial) && <section className="panel instructor-reference">
                  <h3>General exemplary work</h3>
                  <p>Remove the uploaded or pasted general example from this assignment.</p>
                  <button disabled={!!busy} onClick={() => change(v => ({ ...v, exemplar: "", exemplarMaterial: undefined }))}>Remove general example</button>
                </section>}
                <DeadlineControl assignment={a} disabled={!!busy} onChange={patch => change(v => ({ ...v, ...patch }))} />
                <LeniencyControl value={a.leniency} disabled={!!busy} onChange={leniency => change(v => ({ ...v, leniency }))} />
                <PerfectExamples key={a.id} assignment={a} busy={!!busy} aiReady={aiReady} onChange={examples => change(v => v.id === a.id ? { ...v, perfectExamples: examples } : v)} />
                <section className="panel instructor-reference">
                  <h3>Grade like your instructor</h3>
                  <p>Use your past scores and comments to calibrate partial credit and feedback on the same rubric. Only instructor reference grades are used; AI proposals are never treated as instructor examples.</p>
                  <label className="small-label">Instructor calibration
                    <select aria-label="Instructor calibration" disabled={!!busy} value={a.calibrationMode === "off" ? "off" : a.calibrationSourceId ?? "automatic"} onChange={e => { const value = e.target.value; change(v => ({ ...v, calibrationMode: value === "off" ? "off" : "automatic", calibrationSourceId: ["automatic", "off"].includes(value) ? undefined : value })); }}>
                      <option value="automatic">Automatically use examples with this rubric</option>
                      <option value="off">Rubric and exemplary work only</option>
                      {referenceAssignments.map(item => <option key={item.id} value={item.id}>{item.title} · {item.submissions.filter(s => s.instructorReference).length} instructor examples</option>)}
                    </select>
                  </label>
                  <p><strong>{matchingCalibration.length} matching instructor examples available.</strong> Up to four recent examples are used; a student's own reference is excluded when regrading that student.</p>
                  {!!matchingCalibration.length && <ul>{matchingCalibration.map(({ submission }) => <li key={submission.id}>
                    <span>{submission.name}: {submission.instructorReference!.points}/{submission.instructorReference!.maxPoints}</span>{" "}
                    <button className="secondary" disabled={!!busy} aria-label={`Remove ${submission.name} from grading examples`} onClick={() => change(v => ({ ...v, excludedCalibrationIds: [...new Set([...(v.excludedCalibrationIds ?? []), submission.id])] }))}>Remove example</button>
                  </li>)}</ul>}
                  <div className="standard-actions">
                    {a.calibrationMode !== "off" && <button disabled={!!busy} onClick={() => change(v => ({ ...v, calibrationMode: "off" }))}>Stop using all instructor examples</button>}
                    {!!a.excludedCalibrationIds?.length && <button disabled={!!busy} onClick={() => change(v => ({ ...v, excludedCalibrationIds: [] }))}>Restore removed instructor examples ({a.excludedCalibrationIds.length})</button>}
                  </div>
                  <p>Removing an example excludes it from grading for this assignment. Student files, scores and comments are kept. Save changes to keep your selections.</p>
                  {chosenCalibration && !a.confirmed && !a.submissions.length && <button className="secondary" disabled={!!busy} onClick={() => change(v => ({ ...v, criteria: structuredClone(chosenCalibration.criteria), rubricSource: chosenCalibration.rubricSource, confirmed: false }))}>Use this reference rubric</button>}
                  <p className="muted">New submissions use this calibration automatically. Existing grades change only when you regrade them. Different rubrics are not mixed.</p>
                </section>
              </div>
              <aside className="guidance">
                <div className="guidance-art">
                  <BookOpen size={42} />
                  <span>
                    <Check size={19} />
                  </span>
                </div>
                <h2>Consistency starts here.</h2>
                <p>
                  A specific rubric gives every student the same starting point.
                </p>
                <div className="guide-item">
                  <CheckCircle2 size={18} />
                  <div>
                    <strong>Make expectations explicit</strong>
                    <p>
                      Describe what earns full and partial credit for each
                      criterion.
                    </p>
                  </div>
                </div>
                <div className="guide-item">
                  <CheckCircle2 size={18} />
                  <div>
                    <strong>Use examples as a reference</strong>
                    <p>
                      Different approaches can meet the same standard. Exemplary
                      work is not an answer to copy.
                    </p>
                  </div>
                </div>
                <div className="guide-item">
                  <CheckCircle2 size={18} />
                  <div>
                    <strong>Keep the final say</strong>
                    <p>
                      Review the evidence, adjust scores, and approve grades
                      before export.
                    </p>
                  </div>
                </div>
                <div className="privacy-note">
                  <ShieldCheck size={20} />
                  <p>
                    Only you can access this workspace. AI grading sends the
                    rubrics, exemplary work, original submission files, visual content and attached public links to OpenAI.
                  </p>
                </div>
              </aside>
            </div>
          )}
          {tab === "submissions" && (
            <section className="panel">
              <div className="section-heading">
                <span className="section-icon">
                  <Upload size={23} />
                </span>
                <div>
                  <h2>Student submissions</h2>
                  <p>
                    Add the class’s work, then check the names and extracted
                    text.
                  </p>
                </div>
                <span className="badge neutral">
                  {a.submissions.length} / 100 files
                </span>
              </div>
              {!a.confirmed && (
                <div className="inline-note">
                  <AlertCircle size={18} />
                  <span>
                    You can upload now. Confirm the rubric before generating
                    grades.
                  </span>
                  <button
                    className="text-button"
                    onClick={() => setTab("setup")}
                  >
                    Review rubric
                  </button>
                </div>
              )}
              <div
                className="batch-drop"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (!busy) void importStudents(e.dataTransfer.files);
                }}
              >
                <span className="upload-orbit">
                  <Upload size={30} />
                </span>
                <h3>Bring in the whole batch.</h3>
                <p>Drop student submissions here, or choose multiple files.</p>
                <button
                  className="primary"
                  disabled={!!busy}
                  onClick={() => uploadRef.current?.click()}
                >
                  <Plus size={17} /> Choose files
                </button>
                <input
                  ref={uploadRef}
                  type="file"
                  multiple
                  accept={MATERIAL_ACCEPT}
                  aria-label="Upload student submissions"
                  disabled={!!busy}
                  onChange={(e) => {
                    if (e.target.files) void importStudents(e.target.files);
                    e.target.value = "";
                  }}
                />
                <span className="muted">
                  PDF (including scans), DOCX, PPTX, XLSX, PNG, JPG, WebP, text, CSV, HTML or code · 10 MB per file · PDFs up to 40 pages. Each file is one submission; combine multiple pages into one document. Review screenshots before grading. Original files, extracted images and attached links are included alongside the rubric and exemplary work.
                </span>
                <button
                  className="text-button"
                  disabled={!!busy}
                  onClick={() => setPaste(!paste)}
                >
                  Paste a submission instead
                </button>
              </div>
              {paste && (
                <form
                  className="paste-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (a.submissions.length >= 100) {
                      setError("This assignment already has 100 submissions.");
                      return;
                    }
                    change((v) => ({
                      ...v,
                      submissions: [
                        ...v.submissions,
                        {
                          id: crypto.randomUUID(),
                          name: pasteName.trim(),
                          studentId: "",
                          filename: pasteName.trim() + ".txt",
                          text: pasteText.trim(),
                          status: "ready",
                        },
                      ],
                    }));
                    setPaste(false);
                    setPasteName("");
                    setPasteText("");
                  }}
                >
                  <label>
                    Student name
                    <input
                      required
                      value={pasteName}
                      maxLength={160}
                      onChange={(e) => setPasteName(e.target.value)}
                    />
                  </label>
                  <label>
                    Submission text
                    <textarea
                      required
                      minLength={20}
                      maxLength={60000}
                      rows={6}
                      value={pasteText}
                      onChange={(e) => setPasteText(e.target.value)}
                    />
                  </label>
                  <div className="actions">
                    <button
                      className="primary"
                      disabled={
                        !!busy ||
                        pasteText.trim().length < 20 ||
                        !pasteName.trim()
                      }
                    >
                      Add submission
                    </button>
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => setPaste(false)}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
              {a.submissions.some(s => s.sourceKind === "screenshot") && <div className="inline-note">
                <span>Screenshots: review the saved original and optionally read a transcription, then confirm in individual review. Images are sent to OpenAI for reading; original files are saved privately and available after refresh. Older uploads without an original must be uploaded again for visual grading.</span>
                <button className="secondary" disabled={!!busy || !aiReady || !a.submissions.some(s => s.sourceKind === "screenshot" && !s.text && (studentImages.current.has(s.id) || !!s.material))} onClick={() => void readStudentScreenshots()}>Read pending screenshots</button>
                {!aiReady && <span>AI connection required for automatic recognition. You can enter a transcription manually.</span>}
              </div>}
              <div className="list-heading">
                <div>
                  <h3>Files ready for your review</h3>
                  <p className="muted">
                    When AI is connected, uploads are read to find the student’s name. First_Last filenames are the fallback. Verify the detected name and enrolled student ID below.
                  </p>
                </div>
                <span className="badge neutral">
                  {a.submissions.length} submissions
                </span>
              </div>
              {selectionControls(a.submissions)}
              {a.submissions.length ? (
                <div className="upload-list">
                  {a.submissions.map((s) => (
                    <article key={s.id}>
                      <label className="submission-select"><input type="checkbox" aria-label={`Select file ${s.filename} for ${s.name}`} checked={checkedIds.has(s.id)} disabled={!!busy} onChange={e => toggleChecked(s.id, e.target.checked)} /></label>
                      <span className="file-icon">
                        <FileText size={21} />
                      </span>
                      <div className="file-meta">
                        <strong>{s.filename}</strong>
                        <small>
                          {s.sourceKind === "screenshot" && !s.extractionReviewed ? "Screenshot · transcription needs review · " : ""}{s.text.length.toLocaleString()} characters extracted
                        </small>
                      </div>
                      <label>
                        Student name
                        <input
                          aria-label={`Student name for ${s.filename}`}
                          disabled={!!busy}
                          value={s.name}
                          placeholder="First_Last"
                          maxLength={160}
                          onChange={(e) =>
                            modifySubmission(s.id, (v) => ({
                              ...v,
                              name: e.target.value,
                              nameSource: "manual",
                              nameDetectionNote: "",
                            }))
                          }
                        />
                        {s.nameDetectionNote && <small className="name-detection-note">{s.nameDetectionNote}</small>}
                        {filenameStudentName(s.filename).name && s.name !== filenameStudentName(s.filename).name && <button type="button" className="text-button" disabled={!!busy} aria-label={`Use filename name for ${s.filename}`} onClick={() => { const detected = filenameStudentName(s.filename); modifySubmission(s.id, v => ({ ...v, name: detected.name, nameSource: detected.source, nameDetectionNote: detected.note })); }}>Use {filenameStudentName(s.filename).name}</button>}
                      </label>
                      <label>
                        Student ID
                        <input
                          aria-label={`Student ID for ${s.filename}`}
                          disabled={!!busy}
                          value={s.studentId}
                          maxLength={100}
                          placeholder="Optional ID"
                          onChange={(e) =>
                            modifySubmission(s.id, (v) => ({
                              ...v,
                              studentId: e.target.value,
                            }))
                          }
                        />
                      </label>
                      <button
                        className="secondary"
                        onClick={() => selectSubmission(s.id)}
                      >
                        Review submission
                      </button>
                      <SubmissionTiming assignment={a} submission={s} disabled={!!busy} onChange={patch => modifySubmission(s.id, value => ({ ...value, ...patch }))} />
                      {s.result && <LatestGrade submission={s} criteria={a.criteria} timingAssignment={a} compact />}
                      {s.result && <button className="secondary" disabled={!!busy || !aiReady || !a.confirmed || !canGradeSubmission(s)} aria-label={`Regrade ${s.name || s.filename}`} onClick={() => void gradeBatch(s.id)}><RotateCcw size={15} /> Regrade</button>}
                      <button
                        className="icon danger"
                        disabled={!!busy}
                        aria-label={`Remove ${s.filename}`}
                        onClick={() => {
                          if (
                            s.result &&
                            !window.confirm(
                              "Remove this submission and its grade?",
                            )
                          )
                            return;
                          change((v) => ({
                            ...v,
                            submissions: v.submissions.filter(
                              (x) => x.id !== s.id,
                            ),
                          }));
                          const image = studentImages.current.get(s.id);
                          if (image) URL.revokeObjectURL(image.url);
                          studentImages.current.delete(s.id);
                          if (selected === s.id) setSelected("");
                        }}
                      >
                        <Trash2 size={17} />
                      </button>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="empty">
                  <FileText size={30} />
                  <h3>No submissions yet</h3>
                  <p>
                    Upload files or paste a response to start your grading
                    batch.
                  </p>
                </div>
              )}
              <div className="panel-footer">
                <div>
                  <strong>{checkedSubmissions.length} selected · {selectedReady} ready to grade · {selectedGraded} ready to regrade</strong>
                  <p className="muted">
                    Tick files above to choose the batch. Only eligible checked files are processed; unchecked files stay unchanged.
                  </p>
                </div>
                <button
                  className="primary"
                  disabled={!!busy || !aiReady || !a.confirmed || !selectedReady}
                  onClick={() => gradeBatch(undefined, false, checkedSubmissions.map(s => s.id))}
                >
                  <Sparkles size={18} /> Grade selected ({checkedSubmissions.length})
                </button>
                <button className="secondary" disabled={!!busy || !aiReady || !a.confirmed || !selectedGraded} onClick={() => void gradeBatch(undefined, true, checkedSubmissions.map(s => s.id))}><RotateCcw size={16} /> Regrade selected ({checkedSubmissions.length})</button>
              </div>
            </section>
          )}
          {tab === "review" && (
            <>
              <section className="review-toolbar">
                <div className="search">
                  <Search size={18} />
                  <input
                    aria-label="Search students"
                    placeholder="Search student, ID, or filename"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </div>
                <select
                  aria-label="Filter submissions by status"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                >
                  <option value="all">All submissions</option><option value="excused">Excused</option>
                  {Object.entries(statusLabel).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
                <button
                  className="primary"
                  disabled={
                    (reviewed === 0 && !exportDrafts) ||
                    a.submissions.every((s) => !s.result)
                  }
                  onClick={() => {
                    if (reviewDirty) {
                      setError("Apply your review edits before exporting.");
                      return;
                    }
                    download(
                      "grades.csv",
                      exportCSV(a, exportDrafts),
                      "text/csv;charset=utf-8",
                    );
                  }}
                >
                  <Download size={16} /> Export CSV
                </button>
              </section>
              <LeniencyControl value={a.leniency} disabled={!!busy} onChange={leniency => change(v => ({ ...v, leniency }))} />
              {selectionControls(visible)}
              <div className="export-note">
                <label className="checkbox">
                  <input
                    type="checkbox"
                    checked={exportDrafts}
                    onChange={(e) => setExportDrafts(e.target.checked)}
                  />{" "}
                  Include unreviewed drafts in export
                </label>
                <span>Default export: reviewed grades and excused records.</span>
              </div>
              <div className="review-layout">
                <section className="panel student-list">
                  <div className="list-heading">
                    <h3>Submissions</h3>
                    <span>{visible.length}</span>
                  </div>
                  {visible.length ? (
                    visible.map((s) => (
                      <div className="selectable-student" key={s.id}>
                      <label className="submission-select"><input type="checkbox" aria-label={`Select submission for ${s.name || s.filename}`} checked={checkedIds.has(s.id)} disabled={!!busy} onChange={e => toggleChecked(s.id, e.target.checked)} /></label>
                      <button
                        className={
                          "student-row " + (selected === s.id ? "active" : "")
                        }
                        key={s.id}
                        onClick={() => selectSubmission(s.id)}
                      >
                        <span className="student-avatar">
                          {s.name
                            .split(" ")
                            .map((w) => w[0])
                            .slice(0, 2)
                            .join("")
                            .toUpperCase() || "?"}
                        </span>
                        <span className="student-info">
                          <strong>{s.name || s.filename}</strong>
                          <small>{s.studentId || s.filename}</small>
                          <small>{lateness(a, s).status}</small>
                          {s.result && <small>Latest AI grade · {new Date(s.result.gradedAt).toLocaleString()}</small>}
                          <span className={"badge " + s.status}>
                            {s.exemption === "excused" ? "Excused" : statusLabel[s.status]}
                          </span>
                        </span>
                        <span className="student-score">
                          {s.exemption === "excused" ? "Excused" : s.result ? lateness(a, s, total(s.review ?? s.result.scores), possible(a.criteria)).adjustedScore ?? "Pending" : "—"}
                          {s.result && s.exemption !== "excused" && <small>/{possible(a.criteria)}</small>}
                        </span>
                      </button>
                      </div>
                    ))
                  ) : (
                    <div className="empty">
                      <Search size={26} />
                      <p>
                        {a.submissions.length
                          ? "No matching submissions."
                          : "Add submissions to begin."}
                      </p>
                      <button
                        className="secondary"
                        onClick={() => setTab("submissions")}
                      >
                        Add submissions
                      </button>
                    </div>
                  )}
                </section>
                <section className="review-detail">
                  {active ? (
                    <>
                      <div className="panel review-header">
                        <div>
                          <div className="eyebrow">INDIVIDUAL REVIEW</div>
                          <h2>{active.name || active.filename}</h2>
                          <p>
                            {active.studentId ? active.studentId + " · " : ""}
                            {active.filename}
                          </p>
                        </div>
                        <span className={"badge " + active.status}>
                          {active.exemption === "excused" ? "Excused" : statusLabel[active.status]}
                        </span>
                        {active.result && <button className="secondary" disabled={!!busy || !aiReady || !a.confirmed || !canGradeSubmission(active)} onClick={() => void gradeBatch(active.id)}><RotateCcw size={16} /> Regrade submission</button>}
                      </div>
                      <SubmissionTiming assignment={a} submission={active} disabled={!!busy} onChange={patch => modifySubmission(active.id, value => ({ ...value, ...patch }))} />
                      <LatestGrade submission={active} criteria={a.criteria} timingAssignment={a} />
                      {active.instructorReference && <details className="panel instructor-reference">
                        <summary>Earlier instructor reference: {active.instructorReference.points} / {active.instructorReference.maxPoints} (not the latest AI grade)</summary>
                        <div className="eyebrow">INSTRUCTOR REFERENCE GRADE</div>
                        <h3>{active.instructorReference.points} / {active.instructorReference.maxPoints}</h3>
                        <p className="reference-comment">{active.instructorReference.comment}</p>
                        <p className="muted">Your assessment is preserved separately from AI proposals and criterion-level review edits. Regrading does not change it.</p>
                      </details>}
                      {active.error && (
                        <div className="alert error">
                          <AlertCircle size={18} />
                          <p>{active.error}</p>
                        </div>
                      )}
                      <div className="panel">
                        {!active.material && <p>Only extracted text is available for this older submission. Attach the original to include its images and linked work.</p>}
                        <label className="small-label">{active.material ? "Replace original file" : "Attach original file"}
                          <input type="file" accept={MATERIAL_ACCEPT} disabled={!!busy} aria-label="Attach or replace student original" onChange={e => { if (e.target.files?.[0]) void replaceOriginal(e.target.files[0], active); e.target.value = ""; }} />
                        </label>
                      </div>
                      {active.material && <MaterialPreview key={active.material.id} material={active.material} aiReady={aiReady} disabled={!!busy} />}
                      <details
                        className="panel submission-text"
                        open={!active.result}
                      >
                        <summary>
                          <FileText size={18} /> Extracted submission{" "}
                          <span>
                            {active.text.length.toLocaleString()} characters
                          </span>
                        </summary>
                        {active.sourceKind === "screenshot" ? <div className="screenshot-review">
                          {!active.material && studentImages.current.has(active.id) ? <>
                            <img className="rubric-thumbnail" src={studentImages.current.get(active.id)!.url} alt={`Submission screenshot for ${active.name}`} />
                            <details><summary>Inspect at original size</summary><div className="rubric-image-scroll"><img src={studentImages.current.get(active.id)!.url} alt="Full resolution student submission" /></div></details>
                            {!active.text && <button className="secondary" disabled={!!busy || !aiReady} onClick={() => void readStudentScreenshots(active.id)}>Read submission screenshot</button>}
                          </> : !active.material ? <p>Image preview is no longer available. Upload the original again for visual grading, or review the saved transcription against your local copy.</p> : null}
                          {active.material && !active.text && <button type="button" className="secondary" disabled={!!busy || !aiReady} onClick={() => void readStudentScreenshots(active.id)}>Read submission screenshot</button>}
                          {!!active.extractionWarnings?.length && <div className="alert error"><div><strong>Check these details against the original:</strong><ul>{active.extractionWarnings.map((w, i) => <li key={i}>{w}</li>)}</ul></div></div>}
                          <label>Submission transcription
                            <textarea rows={12} maxLength={60000} value={active.text} disabled={!!busy || !!active.result} onChange={e => modifySubmission(active.id, v => ({ ...v, text: e.target.value, extractionReviewed: false }))} placeholder="Read the screenshot or enter its exact text here. Preserve the student's wording and mistakes." />
                          </label>
                          {!active.result && <label><input type="checkbox" checked={!!active.extractionReviewed} disabled={!!busy || (!active.material && active.text.trim().length < 20)} onChange={e => modifySubmission(active.id, v => ({ ...v, extractionReviewed: e.target.checked }))} /> I reviewed the original screenshot and any transcription, and checked unclear details. The grader will also see the saved original image.</label>}
                          {active.result && <p>Transcription is locked because this submission has a grade.</p>}
                        </div> : <pre>{active.text}</pre>}
                        <p className="muted">
                          Grading compares the saved original, embedded visual content, readable linked material and this text against the rubric and exemplary work. Check source coverage below: inaccessible content must not count as a student mistake.
                        </p>
                      </details>
                      {active.result ? (
                        <>
                          <section className="panel">
                            <div className="score-heading">
                              <div>
                                <h3>Criterion-level assessment</h3>
                                <p>
                                  Check the evidence and adjust where needed. These are rubric scores before late-work deductions.
                                </p>
                              </div>
                              <div className="total-score">
                                {scoreTotal}
                                <span> / {possible(a.criteria)}</span>
                              </div>
                            </div>
                            {active.result.calibrationCount !== undefined && <p className="confirmed-note">Instructor calibration: {active.result.calibrationCount} reference example{active.result.calibrationCount === 1 ? "" : "s"} used.</p>}
                            {!!active.result.sources?.length && <details className="source-coverage" open><summary>Sources used and reading limitations</summary><ul>{active.result.sources.map((source, i) => <li key={i}><strong>{source.status}: </strong>{source.url ? <a href={source.url} target="_blank" rel="noreferrer">{source.label}</a> : source.label}<p>{source.detail}</p></li>)}</ul></details>}
                            {active.result.flags.length > 0 && (
                              <div className="flags">
                                <AlertCircle size={18} />
                                <ul>
                                  {active.result.flags.map((flag, i) => (
                                    <li key={i}>{flag}</li>
                                  ))}
                                </ul>
                              </div>
                            )}
                            <fieldset disabled={!!busy || active.exemption === "excused"}>
                              {a.criteria.map((c) => {
                                const score = reviewScores.find(
                                  (s) => s.criterionId === c.id,
                                );
                                if (!score) return null;
                                return (
                                  <article className="score-card" key={c.id}>
                                    <div className="score-card-heading">
                                      <h4>{c.name}</h4>
                                      <label>
                                        <span className="sr-only">
                                          {c.name} score
                                        </span>
                                        <input
                                          aria-label={`${c.name} score`}
                                          type="number"
                                          min={0}
                                          max={c.maxPoints}
                                          step={0.5}
                                          value={score.points}
                                          onChange={(e) => {
                                            setReviewScores((v) =>
                                              v.map((x) =>
                                                x.criterionId === c.id
                                                  ? {
                                                      ...x,
                                                      points: Number(
                                                        e.target.value,
                                                      ),
                                                    }
                                                  : x,
                                              ),
                                            );
                                            setReviewDirty(true);
                                          }}
                                        />
                                        <span>/ {c.maxPoints}</span>
                                      </label>
                                    </div>
                                    <details className="criterion-guide">
                                      <summary>Rubric guidance</summary>
                                      <p>{c.description}</p>
                                    </details>
                                    {score.evidence && (
                                      <blockquote>
                                        <span>FROM THE SUBMISSION</span>“
                                        {score.evidence}”
                                      </blockquote>
                                    )}
                                    <label className="small-label">
                                      Criterion feedback
                                      <textarea
                                        rows={3}
                                        maxLength={8000}
                                        value={score.feedback}
                                        onChange={(e) => {
                                          setReviewScores((v) =>
                                            v.map((x) =>
                                              x.criterionId === c.id
                                                ? {
                                                    ...x,
                                                    feedback: e.target.value,
                                                  }
                                                : x,
                                            ),
                                          );
                                          setReviewDirty(true);
                                        }}
                                      />
                                    </label>
                                  </article>
                                );
                              })}
                              <label className="overall-feedback">
                                Overall feedback
                                <textarea
                                  rows={5}
                                  maxLength={12000}
                                  value={reviewFeedback}
                                  onChange={(e) => {
                                    setReviewFeedback(e.target.value);
                                    setReviewDirty(true);
                                  }}
                                />
                              </label>
                            </fieldset>
                            <div className="panel-footer">
                              <span>
                                {reviewDirty
                                  ? "Review edits not yet applied"
                                  : active.status === "reviewed"
                                    ? "Review complete"
                                    : "Your review is still needed"}
                              </span>
                              <button
                                className="primary"
                                disabled={!!busy || active.exemption === "excused"}
                                onClick={approveReview}
                              >
                                <CheckCheck size={17} /> Mark reviewed
                              </button>
                            </div>
                            <p className="model-note">
                              {active.result.model} ·{" "}
                              {new Date(
                                active.result.gradedAt,
                              ).toLocaleString()}
                              <br />
                              Original suggested total:{" "}
                              {total(active.result.scores)} /{" "}
                              {possible(a.criteria)}. Your edits are stored
                              separately.
                            </p>
                          </section>
                        </>
                      ) : (
                        <section className="panel empty">
                          <Sparkles size={32} />
                          <h3>This submission hasn’t been graded.</h3>
                          <p>
                            {a.confirmed
                              ? "Generate a rubric-based proposal or enter scores yourself."
                              : "Confirm the rubric in Assignment & rubric first."}
                          </p>
                          <div className="actions">
                            <button
                              className="primary"
                              disabled={!!busy || !aiReady || !a.confirmed || !canGradeSubmission(active)}
                              onClick={() => gradeBatch(active.id)}
                            >
                              Generate grade
                            </button>
                            <button
                              className="secondary"
                              disabled={!!busy || !a.confirmed || !canGradeSubmission(active)}
                              onClick={() => manualGrade(active)}
                            >
                              Grade manually
                            </button>
                          </div>
                        </section>
                      )}

                    </>
                  ) : (
                    <section className="panel empty review-empty">
                      <div className="review-empty-icon">
                        <PencilLine size={35} />
                      </div>
                      <h2>Every grade deserves a closer look.</h2>
                      <p>
                        Select a student to see their submission, criterion
                        scores, and feedback side by side.
                      </p>
                      <span className="muted">
                        {reviewed} reviewed · {proposed} awaiting review
                      </span>
                    </section>
                  )}
                </section>
              </div>
            </>
          )}
          <footer>
            <ShieldCheck size={15} /> A grading assistant, with you in control.
            <span>Private workspace · No grades sent to students</span>
          </footer>
        </div>
      </main>
      {settings && (
        <div
          className="modal-backdrop"
          onKeyDown={(e) => {
            if (e.key === "Escape") setSettings(false);
          }}
        >
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="settings-title"
          >
            <div className="section-heading">
              <h2 id="settings-title">Workspace settings</h2>
              <button
                className="icon"
                autoFocus
                aria-label="Close settings"
                onClick={() => setSettings(false)}
              >
                <X />
              </button>
            </div>
            <div className="settings-block">
              <h3>Explore an example</h3>
              <p>
                Try the review workflow with fictional students and illustrative
                grades.
              </p>
              <button
                className="secondary"
                disabled={!!busy}
                onClick={() => {
                  openAssignment(undefined, true);
                  setSettings(false);
                }}
              >
                Open example assignment
              </button>
            </div>
            <div className="settings-block">
              <h3>AI connection</h3>
              <span className={"badge " + (aiReady ? "reviewed" : "error")}>
                {aiReady ? "Connected" : "Not configured"}
              </span>
              <p>
                {aiReady
                  ? "Your server is connected to OpenAI. Grading sends the rubric, instructions, exemplary work, original files, embedded visuals and public links to OpenAI. Original files are stored privately for review."
                  : "The owner needs to configure the server-side OpenAI connection. API keys are never entered into or stored by this browser."}
              </p>
              <button
                className="secondary"
                onClick={async () => {
                  try {
                    const data = await api<WorkspacePayload>("/api/workspace");
                    setAiReady(data.aiReady);
                    setNotice(
                      data.aiReady
                        ? "AI connection is ready."
                        : "AI connection is still pending.",
                    );
                  } catch (e) {
                    setError((e as Error).message);
                  }
                }}
              >
                Check connection
              </button>
            </div>
            <div className="settings-block">
              <h3>Your data</h3>
              <p>
                Saved assignments are private to your sign-in. Uploaded files
                are converted to text in your browser; saved text and grades are
                stored in your workspace. Use Save changes before closing. Only
                click Grade when you intend to send that text to the AI service.
              </p>
              <button
                className="secondary"
                onClick={() =>
                  download(
                    "assignment-backup.json",
                    JSON.stringify(a, null, 2),
                    "application/json",
                  )
                }
              >
                <Download size={16} /> Export assignment backup
              </button>
            </div>
            <div className="settings-block danger-zone">
              <h3>Delete this assignment</h3>
              <p>Removes the saved rubric, submission text, and grades.</p>
              <button
                className="secondary danger"
                disabled={!!busy}
                onClick={() => void deleteAssignment()}
              >
                <Trash2 size={16} /> Delete assignment
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
