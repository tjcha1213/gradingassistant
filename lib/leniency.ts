import { z } from "zod";
export const leniencySchema = z.object({ enabled: z.boolean(), level: z.number().int().min(0).max(100) });
export type Leniency = z.infer<typeof leniencySchema>;
export const defaultLeniency: Leniency = { enabled: false, level: 50 };
export const leniencyLevels = [
  { label: "Strict", description: "Require clear, complete evidence. Use the lower end of justified partial credit for borderline work." },
  { label: "Demanding", description: "Expect precise execution. Use the lower end of justified partial credit, with limited flexibility for minor omissions." },
  { label: "Firm", description: "Give credit for demonstrated knowledge, but apply consistent deductions for incomplete explanations and minor errors." },
  { label: "Slightly strict", description: "Stay close to standard grading, leaning toward the lower justified score when evidence is borderline." },
  { label: "Balanced", description: "Apply the rubric and instructor examples with balanced partial credit and proportional deductions." },
  { label: "Supportive", description: "Give modest benefit of the doubt when understanding is clear despite a small presentation or explanation issue." },
  { label: "Somewhat lenient", description: "Favor demonstrated understanding over polish. Allow more partial credit for substantially correct reasoning." },
  { label: "Lenient", description: "Use the upper end of justified partial credit for minor issues when the core requirements are substantially met." },
  { label: "Highly lenient", description: "Consistently use the upper end of justified partial credit for borderline work. Keep discretionary deductions for minor issues small." },
  { label: "Very lenient", description: "Give the strongest defensible benefit of the doubt and the upper end of justified partial credit. Preserve deductions for substantive mistakes and explicit unmet requirements." },
] as const;
export function leniencyStep(level: number) { return Math.max(1, Math.min(10, Math.round(level / 10))); }
export function leniencyLabel(level: number) { return leniencyLevels[leniencyStep(level) - 1].label; }
export function leniencyDescription(level: number) { return leniencyLevels[leniencyStep(level) - 1].description; }
export function leniencyInstructions(setting?: Leniency) {
  if (!setting?.enabled) return "";
  return `GRADING LENIENCY: ${setting.level}/100 (level ${leniencyStep(setting.level)} of 10: ${leniencyLabel(setting.level)}), on a scale from 0 strict through 50 balanced to 100 very lenient. ${leniencyDescription(setting.level)} Apply the exact setting proportionately within the discretion the rubric allows. This adjusts judgment and partial-credit severity, not rubric weights or maximum points. Explicit rubric requirements, fixed deductions and scoring levels remain authoritative. Use instructor examples as anchors, with this setting guiding only discretionary borderline judgments. Never apply a blanket score bonus, fabricate evidence, award credit for missing work or erase substantive errors. Do not demand criteria absent from the rubric. Inaccessible sources remain an access problem at every setting, never a reason to award zero or full credit. Explain each actual deduction in student-facing feedback.`;
}
