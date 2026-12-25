import { type Filter, jsonAt } from "@zoonk/db";
import { type StoryStep } from "./absence-story";

const hasStep = (step: StoryStep["step"]) =>
  ({ RAW: (row) => jsonAt(row.story).contains([{ step }]) }) satisfies Filter<"absences">;

/**
 * What waits for somebody at school: today's absences nobody explained, whoever was to come later and a class
 * counted as away, and from any day an alarm, what a family said that a person has to read, what reached us too
 * late to ask about, and whoever never came though somebody said they would.
 */
export function listWaiting(today: Date) {
  return {
    // One whose story was deleted is about a child nobody here looks for anymore.
    NOT: { RAW: (row) => jsonAt(row.story).eq([]) },
    OR: [
      { state: { in: ["alarm", "toRead"] } },
      { day: { eq: today }, state: "asked" },
      { day: { lt: today }, messages: false, state: "asked" },
      { ...hasStep("outdated"), day: { lt: today }, state: "asked" },
      { ...hasStep("away"), reason: "later", state: { in: ["announced", "explained"] } },
    ],
  } satisfies Filter<"absences">;
}
