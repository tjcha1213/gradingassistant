import { runtime, owner, body, failure, HttpError } from "../../../lib/server";
import { imageInputSchema, imageResultSchema, imageOutputSchema, imageInstructions, submissionImageInstructions } from "../../../lib/rubric-image";

export async function POST(request: Request) {
  try {
    await owner(request, true);
    if (!runtime.OPENAI_API_KEY)
      throw new HttpError(503, "Screenshot recognition needs the AI connection. You can view your screenshot and enter its text manually for now.");
    const { image, purpose } = imageInputSchema.parse(await body(request, 14100000));
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { Authorization: `Bearer ${runtime.OPENAI_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: runtime.OPENAI_MODEL || "gpt-6.3-astra",
        store: false,
        instructions: purpose === "submission" ? submissionImageInstructions : imageInstructions,
        input: [{ role: "user", content: [
          { type: "input_text", text: purpose === "submission" ? "Transcribe this student submission exactly, without correcting or grading it." : "Read this rubric screenshot and transcribe all visible scoring details." },
          { type: "input_image", image_url: image, detail: "high" },
        ] }],
        max_output_tokens: 16000,
        text: { format: { type: "json_schema", name: "rubric_screenshot", strict: true, schema: imageOutputSchema } },
      }),
      signal: AbortSignal.timeout(120000),
    });
    if (!response.ok) throw new HttpError(response.status === 429 ? 429 : 502,
      "Screenshot recognition could not complete. Try again or check the AI connection and vision-capable model.");
    const data = await response.json() as { status: string; output?: { content?: { type: string; text?: string }[] }[] };
    if (data.status !== "completed") throw new HttpError(502, "Recognition was incomplete. No existing text was replaced. Try a clearer or smaller screenshot.");
    const text = data.output?.flatMap(o => o.content ?? []).filter(c => c.type === "output_text").map(c => c.text).join("");
    if (!text) throw new HttpError(502, "No text was returned. Try a clearer screenshot.");
    return Response.json(imageResultSchema.parse(JSON.parse(text)));
  } catch (error) {
    if (error instanceof Error && ["TimeoutError", "AbortError"].includes(error.name))
      return Response.json({ error: "Screenshot recognition timed out. Your existing text is unchanged; try again." }, { status: 504 });
    return failure(error);
  }
}
