import { z } from "zod";
export const MATERIAL_ACCEPT = ".pdf,.docx,.pptx,.xlsx,.png,.jpg,.jpeg,.webp,.txt,.md,.csv,.tsv,.html,.htm,.json,.xml,.py,.js,.ts,.css";
export const materialIdSchema = z.string().regex(/^[a-f0-9-]{36}\/[a-f0-9-]{36}$/i);
export const sourceSchema = z.object({ label: z.string().max(500), status: z.enum(["included", "read", "unavailable", "partial"]), detail: z.string().max(2000), url: z.string().max(3000).optional() });
export const materialRefSchema = z.object({ id: materialIdSchema, name: z.string().max(250), kind: z.enum(["pdf", "image", "document"]), images: z.number().int().min(0).max(40), links: z.array(z.string().max(3000)).max(50), warnings: z.array(z.string().max(1000)).max(40) });
export type MaterialRef = z.infer<typeof materialRefSchema>;
export type SourceRecord = z.infer<typeof sourceSchema>;
export const bundleSchema = z.object({
  name: z.string().min(1).max(250), kind: z.enum(["pdf", "image", "document"]),
  original: z.string().max(14000000).regex(/^data:[a-zA-Z0-9.+/-]+;base64,[A-Za-z0-9+/]+={0,2}$/),
  text: z.string().max(60000),
  images: z.array(z.object({ label: z.string().max(500), data: z.string().max(14000000).regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/) })).max(40),
  links: z.array(z.string().max(3000)).max(50), warnings: z.array(z.string().max(1000)).max(40),
});
export type MaterialBundle = z.infer<typeof bundleSchema>;
export function publicUrl(raw: string): string | null {
  try {
    const u = new URL(raw);
    if (!["https:", "http:"].includes(u.protocol) || u.username || u.password || (u.port && !["80", "443"].includes(u.port))) return null;
    const h = u.hostname.toLowerCase();
    if (!h.includes(".") || h.includes(":") || /^[\d.]+$/.test(h) || /(^|\.)(localhost|local|internal|test|invalid|home|lan)$/.test(h)) return null;
    u.hash = ""; return u.href;
  } catch { return null; }
}
export function extractLinks(text: string): string[] {
  return [...new Set((text.match(/https?:\/\/[^\s<>"']+/gi) ?? []).map(s => s.replace(/[.,;!?\])}]+$/, "")).map(publicUrl).filter((s): s is string => !!s))];
}
export function materialContent(m: MaterialBundle, role: string): Record<string, unknown>[] {
  const content: Record<string, unknown>[] = [{ type: "input_text", text: `${role} FILE: ${m.name}\n${m.text}\nReader limitations: ${m.warnings.join("; ")}` }];
  if (m.kind === "pdf" && !m.images.length) content.push({ type: "input_file", filename: m.name, file_data: m.original, detail: "high" });
  if (m.kind === "image") content.push({ type: "input_image", image_url: m.original, detail: "high" });
  for (const image of m.images) content.push({ type: "input_text", text: `${role} / ${m.name} / ${image.label}` }, { type: "input_image", image_url: image.data, detail: "high" });
  return content;
}
