import { z } from "zod";
export const leniencySchema = z.object({ enabled: z.boolean(), level: z.number().int().min(0).max(100) });
export type Leniency = z.infer<typeof leniencySchema>;
export const defaultLeniency: Leniency = { enabled: false, level: 50 };
export function leniencyLabel(level: number) {
  return level < 20 ? "Strict" : level < 40 ? "Somewhat strict" : level <= 60 ? "Balanced" : level <= 80 ? "Lenient" : "Very lenient";
}
export function leniencyDescription(level: number) {
  return level < 40 ? "Require clear evidence for each criterion. Use the lower end of justified partial credit when work is borderline."
    : level <= 60 ? "Apply the rubric and instructor examples with balanced partial credit."
    : "Give demonstrated understanding the benefit of the doubt. Use the upper end of justified partial credit for minor issues and borderline work.";
}
export function leniencyInstructions(setting?: Leniency) {
  if (!setting?.enabled) return "";
  return `GRADING LENIENCY: ${setting.level}/100 (${leniencyLabel(setting.level)}), on a scale from 0 strict through 50 balanced to 100 very lenient. ${leniencyDescription(setting.level)} Apply the exact setting proportionately within the discretion the rubric allows. This adjusts judgment and partial-credit severity, not rubric weights or maximum points. Explicit rubric requirements, fixed deductions and scoring levels remain authoritative. Use instructor examples as anchors, with this setting guiding only discretionary borderline judgments. Never apply a blanket score bonus, fabricate evidence, award credit for missing work or erase substantive errors. Do not demand criteria absent from the rubric. Inaccessible sources remain an access problem at every setting, never a reason to award zero or full credit. Explain each actual deduction in student-facing feedback.`;
}
