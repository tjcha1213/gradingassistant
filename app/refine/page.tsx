import type { Metadata } from "next";
import { requireChatGPTUser } from "../chatgpt-auth";
import TextRefiner from "./text-refiner";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Text Refiner · Grading Assistant",
  description: "Polish instructor feedback into clear, student-facing guidance.",
};

export default async function RefinePage() {
  const user = await requireChatGPTUser("/refine");
  return <TextRefiner displayName={user.displayName} />;
}
