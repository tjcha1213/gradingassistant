export type DetectedStudentName = { name: string; source: "document" | "filename" | "unknown"; note: string };
const reserved = /^(assignment|homework|submission|report|essay|rubric|draft|final|project|survey|data|visualization|visualizations|screenshot|image|chart|table|student|name|first|last|gss|lab|week|chapter|untitled)$/i;
export function formatStudentName(first: string, last: string) {
  const valid = /^[\p{L}\p{M}][\p{L}\p{M} .’'\-]*$/u;
  first = first.trim().replace(/\s+/g, " "); last = last.trim().replace(/\s+/g, " ");
  if (!valid.test(first) || !valid.test(last) || reserved.test(first) || reserved.test(last) || first.length + last.length > 159) return "";
  return `${first}_${last}`;
}
export function filenameStudentName(filename: string): DetectedStudentName {
  const base = filename.replace(/\.[^.]+$/, "");
  const namePrefix = base.replace(/[\s_-]+(?:assignment|homework|submission|report|essay|rubric|draft|final|project|survey|data|visualization|screenshot|image|chart|table|lab|week|chapter)(?=$|[\s\d#_-]).*$/i, "").replace(/\s+\(\d+\)$/, "").trim();
  const reversed = namePrefix.split(",").map(s => s.trim());
  if (reversed.length === 2) {
    const name = formatStudentName(reversed[1], reversed[0]);
    if (name) return { name, source: "filename", note: "Name read from a Last, First filename — please verify against the student's work." };
  }
  let parts = base.split("_").map(s => s.trim()).filter(Boolean);
  const stop = parts.findIndex(p => /^\d|^(assignment|homework|submission|report|essay|rubric|draft|final|project|survey|data|visualization|screenshot|image|chart|table|lab|week|chapter)(?=$|[\s\d#_-])/i.test(p));
  if (stop >= 0) parts = parts.slice(0, stop);
  if (parts.length === 1 && base.includes("_")) parts = parts[0].replace(/([\p{Ll}])([\p{Lu}])/gu, "$1 $2").split(/\s+/);
  const name = parts.length === 2 ? formatStudentName(parts[0], parts[1]) : "";
  return name ? { name, source: "filename", note: "Name inferred from filename — please verify against the student's work." } : { name: "", source: "unknown", note: "No clear student name found. Enter First_Last; assignment titles are not used as names." };
}
