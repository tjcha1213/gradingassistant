import { z } from "zod";
import { owner, body, failure } from "../../../../lib/server";
import { materialIdSchema } from "../../../../lib/materials";
import { loadMaterial } from "../../../../lib/material-server";
import { readLinks } from "../../../../lib/linked-sources";
export async function POST(request: Request) {
  try {
    const user = await owner(request, true);
    const { id } = z.object({ id: materialIdSchema }).parse(await body(request, 1000));
    return Response.json(await readLinks(user, id, await loadMaterial(user, id), true));
  } catch (e) { return failure(e); }
}
