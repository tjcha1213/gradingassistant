"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  Check,
  Clipboard,
  Loader2,
  MessageSquareText,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

type Tone = "supportive" | "balanced" | "direct";
type RefineResult = { refined: string; changes: string[] };

export default function TextRefiner({ displayName }: { displayName: string }) {
  const [text, setText] = useState("");
  const [direction, setDirection] = useState("");
  const [tone, setTone] = useState<Tone>("balanced");
  const [result, setResult] = useState<RefineResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [aiReady, setAiReady] = useState<boolean | null>(null);

  useEffect(() => {
    fetch("/api/refine")
      .then(async (response) => {
        const data = (await response.json()) as {
          aiReady?: boolean;
          error?: string;
        };
        if (!response.ok) throw new Error(data.error || "Connection check failed.");
        setAiReady(Boolean(data.aiReady));
      })
      .catch((requestError: Error) => {
        setAiReady(false);
        setError(requestError.message);
      });
  }, []);

  async function refine() {
    if (!text.trim() || busy) return;
    setBusy(true);
    setError("");
    setCopied(false);
    try {
      const response = await fetch("/api/refine", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, direction, tone }),
      });
      const data = (await response.json()) as RefineResult & { error?: string };
      if (!response.ok) throw new Error(data.error || "Refinement failed.");
      setResult({ refined: data.refined, changes: data.changes });
    } catch (requestError) {
      setError((requestError as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function copyResult() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.refined);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Copy failed. Select the refined text and copy it manually.");
    }
  }

  function clear() {
    setText("");
    setDirection("");
    setTone("balanced");
    setResult(null);
    setError("");
    setCopied(false);
  }

  return (
    <div className="app-layout refiner-layout">
      <aside className="sidebar">
        <Link className="brand" href="/">
          <span className="brand-icon">
            <BookOpen size={23} />
          </span>
          <span>
            Grading<span className="brand-sub">ASSISTANT</span>
          </span>
        </Link>
        <div className="workspace-label">TEACHING WORKSPACE</div>
        <Link className="nav-item" href="/">
          <ArrowLeft size={19} /> Assignments
        </Link>
        <Link className="nav-item current" href="/refine" aria-current="page">
          <MessageSquareText size={19} /> Text refiner
        </Link>
        <div className="sidebar-bottom">
          <div className="example-box refiner-note">
            <ShieldCheck size={21} />
            <strong>Instructor review required</strong>
            <p>
              Check every score, deadline, and claim before sharing the message
              with a student.
            </p>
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
            Workspace <span>/</span> <strong>Text refiner</strong>
          </div>
          <div className="topbar-actions">
            <span className={"connection " + (aiReady ? "online" : "")}>
              <i />
              {aiReady === null
                ? "Checking AI"
                : aiReady
                  ? "AI connected"
                  : "AI setup pending"}
            </span>
            <Link className="secondary refiner-back" href="/">
              <ArrowLeft size={16} /> Back to assignments
            </Link>
          </div>
        </header>

        <div className="refiner-workspace">
          <header className="refiner-heading">
            <div>
              <div className="eyebrow">STUDENT-FACING FEEDBACK</div>
              <h1>Refine a message before you send it.</h1>
              <p>
                Turn rough grading notes into clear, constructive guidance while
                preserving your meaning, scores, and expectations.
              </p>
            </div>
            <span className="refiner-heading-icon" aria-hidden="true">
              <Sparkles size={25} />
            </span>
          </header>

          {error && (
            <div className="alert error refiner-alert" role="alert">
              <p>{error}</p>
            </div>
          )}

          <div className="refiner-grid">
            <section className="panel refiner-panel" aria-labelledby="draft-title">
              <div className="refiner-panel-heading">
                <div>
                  <span>INPUT</span>
                  <h2 id="draft-title">Instructor draft</h2>
                </div>
                <small>{text.length.toLocaleString()} / 12,000</small>
              </div>
              <label>
                Message or grading notes
                <textarea
                  className="refiner-textarea"
                  value={text}
                  maxLength={12000}
                  onChange={(event) => setText(event.target.value)}
                  placeholder="Paste the feedback you want to give the student…"
                />
              </label>
              <div className="refiner-options">
                <label>
                  Tone
                  <select
                    value={tone}
                    onChange={(event) => setTone(event.target.value as Tone)}
                  >
                    <option value="supportive">Supportive</option>
                    <option value="balanced">Balanced</option>
                    <option value="direct">Direct</option>
                  </select>
                </label>
                <label>
                  <span className="refiner-label">
                    Additional direction <small>(optional)</small>
                  </span>
                  <textarea
                    value={direction}
                    maxLength={2000}
                    onChange={(event) => setDirection(event.target.value)}
                    placeholder="Example: Keep the score explanation concise and end with two next steps."
                  />
                </label>
              </div>
              <div className="refiner-actions">
                <button
                  className="primary"
                  disabled={!text.trim() || busy || aiReady === false}
                  onClick={() => void refine()}
                >
                  {busy ? <Loader2 className="spin" size={17} /> : <Sparkles size={17} />}
                  {busy ? "Refining…" : "Refine message"}
                </button>
                <button className="text-button" disabled={busy || (!text && !result)} onClick={clear}>
                  <RotateCcw size={15} /> Clear
                </button>
              </div>
              <p className="refiner-privacy">
                Your draft is sent to the configured AI service only when you
                select Refine message. It is not sent to students.
              </p>
            </section>

            <section className="panel refiner-panel result-panel" aria-labelledby="result-title">
              <div className="refiner-panel-heading">
                <div>
                  <span>OUTPUT</span>
                  <h2 id="result-title">Refined message</h2>
                </div>
                {result && (
                  <button className="secondary copy-button" onClick={() => void copyResult()}>
                    {copied ? <Check size={16} /> : <Clipboard size={16} />}
                    {copied ? "Copied" : "Copy"}
                  </button>
                )}
              </div>
              {result ? (
                <>
                  <label className="sr-only" htmlFor="refined-message">
                    Refined student-facing message
                  </label>
                  <textarea
                    id="refined-message"
                    className="refiner-textarea result-textarea"
                    value={result.refined}
                    onChange={(event) =>
                      setResult({ ...result, refined: event.target.value })
                    }
                  />
                  {result.changes.length > 0 && (
                    <div className="change-summary">
                      <strong>What changed</strong>
                      <ul>
                        {result.changes.map((change) => (
                          <li key={change}>{change}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <div className="refiner-actions">
                    <button
                      className="secondary"
                      onClick={() => {
                        setText(result.refined);
                        setResult(null);
                        setCopied(false);
                      }}
                    >
                      Use as new draft
                    </button>
                  </div>
                </>
              ) : (
                <div className="refiner-empty">
                  <span>
                    <MessageSquareText size={28} />
                  </span>
                  <h2>Your polished feedback will appear here.</h2>
                  <p>
                    You can edit the result before copying it. Always verify
                    grades, dates, and assignment-specific details.
                  </p>
                </div>
              )}
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
