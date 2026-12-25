import { type writeLessonDraft } from "@zoonk/ai/tasks/lesson-writer/lesson-writer";
import { recordedOutput } from "./recorded-outputs";

type RecordedDraft = Awaited<ReturnType<typeof writeLessonDraft>>["data"];

const recordedDraft = recordedOutput<RecordedDraft>("lesson-draft");

export const heldBackDraft: RecordedDraft = {
  ...recordedDraft,
  screens: recordedDraft.screens.map((screen, index) =>
    index === 2 && screen.kind === "explanation"
      ? { ...screen, text: `It's worth noting that ${screen.text}` }
      : screen,
  ),
};
