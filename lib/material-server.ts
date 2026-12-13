import { runtime, HttpError } from "./server";
import { bundleSchema, materialIdSchema, type MaterialBundle, type SourceRecord } from "./materials";
export type StoredMaterial = MaterialBundle & { visualLinksChecked?: boolean; linkRead?: { text: string; sources: SourceRecord[]; checkedAt: string } };
export async function loadMaterial(user: string, id: string): Promise<StoredMaterial> {
  materialIdSchema.parse(id);
  if (!runtime.BUCKET) throw new HttpError(503, "File storage is not configured.");
  const obj = await runtime.BUCKET.get(`${user}/${id}.json`);
  if (!obj) throw new HttpError(404, "An original file is missing. Upload it again before grading.");
  const value = await obj.json<StoredMaterial>(); bundleSchema.parse(value); return value;
}
export async function saveMaterial(user: string, id: string, value: StoredMaterial) {
  await runtime.BUCKET.put(`${user}/${id}.json`, JSON.stringify(value), { httpMetadata: { contentType: "application/json" } });
}
