import { env } from "cloudflare:workers";
import { getChatGPTUser } from "../app/chatgpt-auth";
export const runtime = env as unknown as {
  DB: D1Database;
  BUCKET: R2Bucket;
  OPENAI_API_KEY?: string;
  OPENAI_MODEL?: string;
};
export async function owner(request: Request, write = false) {
  const user = await getChatGPTUser();
  if (!user)
    throw new HttpError(401, "Sign in to use your private grading workspace.");
  if (write) {
    const origin = request.headers.get("origin");
    if (origin && origin !== new URL(request.url).origin)
      throw new HttpError(403, "Cross-site requests are not accepted.");
  }
  return user.userId;
}
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export function failure(error: unknown) {
  if (error instanceof HttpError)
    return Response.json({ error: error.message }, { status: error.status });
  if (error instanceof Error && error.name === "ZodError")
    return Response.json(
      { error: "Some fields are missing or exceed the allowed limits." },
      { status: 400 },
    );
  return Response.json(
    {
      error:
        error instanceof Error
          ? error.message
          : "The request could not be completed.",
    },
    { status: 400 },
  );
}
export async function body(request: Request, limit = 1900000) {
  const text = await request.text();
  if (new TextEncoder().encode(text).length > limit)
    throw new HttpError(
      413,
      "This assignment is too large. Split it into smaller grading batches.",
    );
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, "Invalid request data.");
  }
}
