import { z } from "zod";
import { assignmentSchema, validateAssignment } from "../../../lib/grading";
import { runtime, owner, body, failure, HttpError } from "../../../lib/server";
export async function GET(request: Request) {
  try {
    const user = await owner(request);
    const result = await runtime.DB.prepare(
      "SELECT payload, revision FROM assignments WHERE owner = ? ORDER BY updated_at DESC",
    )
      .bind(user)
      .all<{ payload: string; revision: number }>();
    return Response.json(
      {
        assignments: result.results.map((r) => ({
          assignment: JSON.parse(r.payload),
          revision: r.revision,
        })),
        aiReady: !!runtime.OPENAI_API_KEY,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return failure(e);
  }
}
export async function POST(request: Request) {
  try {
    const user = await owner(request, true);
    const input = z
      .object({
        assignment: assignmentSchema,
        revision: z.number().int().min(0),
      })
      .parse(await body(request));
    validateAssignment(input.assignment);
    const { assignment, revision } = input;
    assignment.updatedAt = new Date().toISOString();
    const payload = JSON.stringify(assignment);
    if (revision === 0) {
      const count = await runtime.DB.prepare(
        "SELECT COUNT(*) AS n FROM assignments WHERE owner=?",
      )
        .bind(user)
        .first<{ n: number }>();
      if ((count?.n ?? 0) >= 50)
        throw new HttpError(
          400,
          "You can keep up to 50 assignments. Export and delete an older one first.",
        );
      const r = await runtime.DB.prepare(
        "INSERT OR IGNORE INTO assignments (id,owner,payload,revision,updated_at) VALUES (?,?,?,1,?)",
      )
        .bind(assignment.id, user, payload, assignment.updatedAt)
        .run();
      if (!r.meta.changes)
        throw new HttpError(
          409,
          "This assignment already exists. Reload to get the latest version.",
        );
    } else {
      const r = await runtime.DB.prepare(
        "UPDATE assignments SET payload=?, revision=revision+1, updated_at=? WHERE id=? AND owner=? AND revision=?",
      )
        .bind(payload, assignment.updatedAt, assignment.id, user, revision)
        .run();
      if (!r.meta.changes)
        throw new HttpError(
          409,
          "This assignment changed in another tab. Export a backup, then reload before saving.",
        );
    }
    return Response.json({
      revision: revision + 1,
      updatedAt: assignment.updatedAt,
    });
  } catch (e) {
    return failure(e);
  }
}
export async function DELETE(request: Request) {
  try {
    const user = await owner(request, true);
    const { id } = z
      .object({ id: z.string().min(1).max(80) })
      .parse(await body(request, 1000));
    await runtime.DB.prepare("DELETE FROM assignments WHERE id=? AND owner=?")
      .bind(id, user)
      .run();
    if (runtime.BUCKET) {
      let cursor: string | undefined;
      do {
        const listed = await runtime.BUCKET.list({ prefix: `${user}/${id}/`, cursor });
        if (listed.objects.length) await runtime.BUCKET.delete(listed.objects.map(o => o.key));
        cursor = listed.truncated ? listed.cursor : undefined;
      } while (cursor);
    }
    return Response.json({ ok: true });
  } catch (e) {
    return failure(e);
  }
}
