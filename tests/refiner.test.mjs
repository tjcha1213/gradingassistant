import assert from "node:assert/strict";
import test from "node:test";
import {
  refinementInputSchema,
  refinementInstructions,
} from "../lib/refiner.ts";

test("refiner accepts bounded instructor input and tone", () => {
  const parsed = refinementInputSchema.parse({
    text: "Your analysis is clear, but the evidence needs citations.",
    direction: "End with one concrete next step.",
    tone: "supportive",
  });
  assert.equal(parsed.tone, "supportive");
  assert.match(parsed.direction, /next step/);
});

test("refiner rejects empty and oversized drafts", () => {
  assert.equal(
    refinementInputSchema.safeParse({ text: "", direction: "", tone: "balanced" }).success,
    false,
  );
  assert.equal(
    refinementInputSchema.safeParse({ text: "x".repeat(12001), direction: "", tone: "balanced" }).success,
    false,
  );
});

test("refinement rules preserve grading details and standards", () => {
  const rules = refinementInstructions("direct");
  assert.match(rules, /scores, point values, dates, requirements/);
  assert.match(rules, /Do not weaken academic standards/);
  assert.match(rules, /concise, direct language/);
});
