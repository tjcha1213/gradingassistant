import { z } from "zod";
import {
  refinementInputSchema,
  refinementInstructions,
} from "../../../lib/refiner";
import {
  runtime,
  owner,
  body,
  failure,
  HttpError,
} from "../../../lib/server";

const string = { type: "string" };
const outputSchema = {
  type: "object",
  properties: {
    refined: string,
    changes: { type: "array", items: string },
  },
  required: ["refined", "changes"],
  additionalProperties: false,
};

export async function GET(request: Request) {
  try {
    await owner(request);
    return Response.json({ aiReady: Boolean(runtime.OPENAI_API_KEY) });
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request) {
  try {
    await owner(request, true);
    if (!runtime.OPENAI_API_KEY)
      throw new HttpError(
        503,
        "The AI service is not connected yet. Add the OpenAI API key before refining feedback.",
      );

    const input = refinementInputSchema.parse(await body(request, 60000));
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${runtime.OPENAI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: runtime.OPENAI_MODEL || "gpt-6.3-astra",
        store: false,
        instructions: refinementInstructions(input.tone),
        input: [
          {
            role: "user",
            content: [
              {
                type: "input_text",
                text: JSON.stringify({
                  instructorDraft: input.text,
                  additionalDirection: input.direction,
                }),
              },
            ],
          },
        ],
        max_output_tokens: 4000,
        text: {
          format: {
            type: "json_schema",
            name: "refined_feedback",
            strict: true,
            schema: outputSchema,
          },
        },
      }),
      signal: AbortSignal.timeout(60000),
    });

    if (!response.ok)
      throw new HttpError(
        response.status === 429 ? 429 : 502,
        response.status === 429
          ? "The AI service is busy or its quota is exhausted. Try again shortly."
          : "The AI service could not refine this message. Check the configured model and try again.",
      );

    const data = (await response.json()) as {
      status: string;
      output?: { content?: { type: string; text?: string }[] }[];
    };
    if (data.status !== "completed")
      throw new HttpError(502, "The refinement was incomplete. Try again.");

    const output = data.output
      ?.flatMap((item) => item.content ?? [])
      .filter((item) => item.type === "output_text")
      .map((item) => item.text)
      .join("");
    if (!output)
      throw new HttpError(502, "The AI service did not return refined text.");

    const result = z
      .object({
        refined: z.string().trim().min(1).max(16000),
        changes: z.array(z.string().trim().min(1).max(300)).max(6),
      })
      .parse(JSON.parse(output));
    return Response.json(result);
  } catch (error) {
    if (
      error instanceof Error &&
      (error.name === "TimeoutError" || error.name === "AbortError")
    )
      return Response.json(
        { error: "The refinement request timed out. Try again." },
        { status: 504 },
      );
    return failure(error);
  }
}
