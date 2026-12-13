import { z } from "zod";
export const timestampSchema = z.string().datetime({ offset: true });
export const latePolicySchema = z.object({ enabled: z.boolean(), percentPerDay: z.number().min(0).max(100), capPercent: z.number().min(0).max(100), graceHours: z.number().min(0).max(168) });
export const defaultLatePolicy = { enabled: false, percentPerDay: 10, capPercent: 50, graceHours: 0 };
export type LatePolicy = z.infer<typeof latePolicySchema>;
export type TimingAssignment = { dueAt?: string; latePolicy?: LatePolicy };
export type TimingSubmission = { submittedAt?: string; extensionUntil?: string; exemption?: "none" | "late_penalty" | "excused"; exemptionNote?: string };
export function lateness(a: TimingAssignment, s: TimingSubmission, score: number | null = null, maximum = 0) {
  const policy = a.latePolicy ?? defaultLatePolicy;
  const dueAt = s.extensionUntil ?? a.dueAt;
  const delta = dueAt && s.submittedAt ? Date.parse(s.submittedAt) - Date.parse(dueAt) : null;
  const chargeable = delta === null ? 0 : Math.max(0, delta - policy.graceHours * 3600000);
  const daysLate = Math.ceil(chargeable / 86400000);
  const status = s.exemption === "excused" ? "Excused" : s.exemption === "late_penalty" ? "Late penalty waived" : !dueAt ? "No due date" : delta === null ? "Submission time needed" : delta <= 0 ? "On time" : chargeable === 0 ? "Within grace period" : `Late · ${daysLate} day${daysLate === 1 ? "" : "s"}`;
  const percent = policy.enabled && !["late_penalty", "excused"].includes(s.exemption ?? "") ? Math.min(policy.capPercent, daysLate * policy.percentPerDay) : 0;
  const deduction = score === null ? 0 : Math.min(score, Math.round(maximum * percent) / 100);
  const pending = !!dueAt && !s.submittedAt && policy.enabled && !["late_penalty", "excused"].includes(s.exemption ?? "");
  const adjustedScore = s.exemption === "excused" || pending || score === null ? null : Math.round(Math.max(0, score - deduction) * 100) / 100;
  return { status, dueAt, daysLate, percent, deduction, adjustedScore, pending };
}
export function localDateInput(value?: string) {
  if (!value) return "";
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}T${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}
export function inputTimestamp(value: string) { return value && Number.isFinite(new Date(value).getTime()) ? new Date(value).toISOString() : undefined; }
