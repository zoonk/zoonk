import "server-only";
import { isUuid } from "@zoonk/utils/uuid";
import { getLearnerScope } from "../../learner/_utils/learner-scope";
import { loadSpeakingSection } from "./_utils/load-speaking-section";
import { type SpeakingSectionView } from "./speaking-contract";

export type SpeakingSectionResult =
  | { section: SpeakingSectionView; status: "ready" }
  | { status: "notFound" | "unauthorized" };

export async function getSpeakingSection(sectionId: string): Promise<SpeakingSectionResult> {
  const learner = await getLearnerScope();

  if (!learner) {
    return { status: "unauthorized" };
  }

  const section = isUuid(sectionId) ? await loadSpeakingSection({ learner, sectionId }) : null;

  return section ? { section, status: "ready" } : { status: "notFound" };
}
