import { z } from "zod";
import { owner, body, failure, runtime } from "../../../lib/server";
import { bundleSchema } from "../../../lib/materials";
import { loadMaterial, saveMaterial } from "../../../lib/material-server";
import { detectStudentName } from "../../../lib/student-name-reader";
export async function POST(request: Request) {
  try {
    const user = await owner(request, true);
    const { assignmentId, material, identifyStudent } = z.object({ assignmentId: z.string().uuid(), material: bundleSchema, identifyStudent: z.boolean().optional() }).parse(await body(request, 28000000));
    const id = `${assignmentId}/${crypto.randomUUID()}`;
    await saveMaterial(user, id, material);
    const studentName = identifyStudent ? await detectStudentName(material, runtime.OPENAI_API_KEY, runtime.OPENAI_MODEL) : undefined;
    return Response.json({ studentName, id, name: material.name, kind: material.kind, images: material.images.length, links: material.links, warnings: material.warnings });
  } catch (e) { return failure(e); }
}
export async function GET(request: Request) {
  try {
    const user = await owner(request); const params = new URL(request.url).searchParams;
    const m = await loadMaterial(user, params.get("id") ?? "");
    const asset = params.get("asset");
    if (asset !== null) {
      const original = asset === "original";
      const value = original ? m.original : m.images[Number(asset)]?.data;
      if (!value) return new Response("Asset not found", { status: 404 });
      const [header, encoded] = value.split(","); const mime = header.slice(5).split(";")[0];
      const safeInline = ["application/pdf", "image/png", "image/jpeg", "image/webp"].includes(mime);
      return new Response(Uint8Array.from(atob(encoded), c => c.charCodeAt(0)), { headers: {
        "Content-Type": safeInline ? mime : "application/octet-stream", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
        "Content-Disposition": `${safeInline && !params.has("download") ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(m.name)}`,
      } });
    }
    return Response.json({ linkRead: m.linkRead ?? null }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) { return failure(e); }
}
