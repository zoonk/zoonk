import { type ActivityContentFor } from "@zoonk/core/library/activities/activity-templates";
import { TryResult } from "../../lesson/feedback/try-result";

/** What the learner's notes made, over what to change in them. A tune has no name to give. */
export function PlayedTry({
  content,
  name,
}: {
  content: ActivityContentFor<"keyboardFretboard">;
  name: string | null;
}) {
  return <TryResult line={content.practice?.hints.at(-1)?.text} word={name} />;
}
