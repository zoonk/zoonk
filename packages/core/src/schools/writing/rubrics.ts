import { type WritingKind } from "@zoonk/ai/tasks/schools/writing-task-schema";
import { type ReadyPoint, type RubricsByBand, type WritingBand } from "./rubric-bands";
import { LETTER_POINTS } from "./rubric-letter";
import { NEWS_POINTS } from "./rubric-news";
import { OPINION_POINTS } from "./rubric-opinion";
import { POEM_POINTS } from "./rubric-poem";
import { POEM_SPELLING } from "./rubric-poem-spelling";
import { REPORT_POINTS } from "./rubric-report";
import { SHARED_POINTS } from "./rubric-shared";
import { STORY_POINTS } from "./rubric-story";

const OWN: Record<Exclude<WritingKind, "poem">, RubricsByBand> = {
  letter: LETTER_POINTS,
  news: NEWS_POINTS,
  opinion: OPINION_POINTS,
  report: REPORT_POINTS,
  story: STORY_POINTS,
};

const OLDEST_CHILD = 10;
const OLDEST_YOUNG_TEEN = 14;

export function getWritingBand(age: number): WritingBand {
  if (age <= OLDEST_CHILD) {
    return "children";
  }

  return age <= OLDEST_YOUNG_TEEN ? "youngTeens" : "teens";
}

/** What a text of this kind is read for at this age, ideas first and spelling last. */
export function listRubricPoints({ age, kind }: { age: number; kind: WritingKind }): ReadyPoint[] {
  const band = getWritingBand(age);

  return kind === "poem"
    ? [...POEM_POINTS[band], POEM_SPELLING[band]]
    : [...OWN[kind][band], ...SHARED_POINTS[band]];
}
