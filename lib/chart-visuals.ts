import { publicUrl, type SourceRecord } from "./materials.ts";
export function chartImageUrl(raw: string): string | null {
  const safe = publicUrl(raw); if (!safe) return null;
  const u = new URL(safe);
  const match = u.hostname === "datawrapper.dwcdn.net" ? u.pathname.match(/^\/([a-zA-Z0-9]{5})(?:\/|$)/) : ["www.datawrapper.de", "datawrapper.de"].includes(u.hostname) ? u.pathname.match(/^\/_\/([a-zA-Z0-9]{5})(?:\/|$)/) : null;
  return match ? `https://datawrapper.dwcdn.net/${match[1]}/full.png` : null;
}
export async function readChartVisuals(links: string[], role: string) {
  const parts: Record<string, unknown>[] = [], sources: SourceRecord[] = [];
  const urls = [...new Set(links.map(chartImageUrl).filter((s): s is string => !!s))].slice(0, 10);
  for (const url of urls) {
    try {
      const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(15000) });
      if (!response.ok || !response.headers.get("content-type")?.startsWith("image/png")) throw new Error("Public chart image unavailable.");
      if (Number(response.headers.get("content-length")) > 5000000) throw new Error("Chart image exceeds 5 MB.");
      const reader = response.body!.getReader(); let size = 0; const chunks: Uint8Array[] = [];
      while (true) { const chunk = await reader.read(); if (chunk.done) break; size += chunk.value.length; if (size > 5000000) { await reader.cancel(); throw new Error("Chart image exceeds 5 MB."); } chunks.push(chunk.value); }
      const bytes = new Uint8Array(size); let offset = 0; for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
      if (size < 8 || bytes[0] !== 137 || bytes[1] !== 80 || bytes[2] !== 78 || bytes[3] !== 71) throw new Error("Invalid chart image.");
      let binary = ""; for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
      parts.push({ type: "input_text", text: `${role} — linked chart visual: ${url}. Inspect axes, units, legends, source notes, chart choice and visual clarity. This is the current public static chart image; interactive tooltips and historical versions are not captured.` }, { type: "input_image", image_url: `data:image/png;base64,${btoa(binary)}`, detail: "high" });
      sources.push({ label: `${role}: chart visual`, url, status: "included", detail: "Public Datawrapper PNG supplied directly for visual assessment. Interactive behavior and historical versions are not captured." });
    } catch (e) { sources.push({ label: `${role}: chart visual`, url, status: "unavailable", detail: (e as Error).message + " Upload a chart screenshot or PDF if needed." }); }
  }
  return { parts, sources };
}
