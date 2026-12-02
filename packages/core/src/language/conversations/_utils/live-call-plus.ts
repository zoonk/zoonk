import { type LanguageConversation } from "@zoonk/db";
import { getLongestCallSeconds } from "../../../entitlements/limits";

const SECONDS_PER_MINUTE = 60;

/** Checkpoints, exam tasks and practice lengths past the free plan's come with Plus. */
export function isPlusOnlyLiveCall({
  kind,
  minutes,
  studyBlockId,
}: Pick<LanguageConversation, "kind" | "minutes"> &
  Partial<Pick<LanguageConversation, "studyBlockId">>): boolean {
  return (
    kind === "checkpoint" ||
    kind === "examSpeaking" ||
    (kind === "practice" &&
      (Boolean(studyBlockId) || minutes * SECONDS_PER_MINUTE > getLongestCallSeconds("free")))
  );
}
