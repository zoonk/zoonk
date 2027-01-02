import { WRITING_KINDS, type WritingKind } from "@zoonk/ai/tasks/schools/writing-task-schema";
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

const toShared = (band: WritingBand) =>
  SHARED_POINTS[band].map((point) => ({ ...point, key: `${band}.${point.key}` }));

/** A poem's spelling is its own: a rule may be broken there, if the reader can see why. */
const toOwn = (band: WritingBand, kind: WritingKind) => {
  const own = kind === "poem" ? [...POEM_POINTS[band], POEM_SPELLING[band]] : OWN[kind][band];
  return own.map((point) => ({ ...point, key: `${band}.${kind}.${point.key}` }));
};

/**
 * What a text of this kind is read for at this age, ideas first and spelling last. Two texts are put together by a
 * point's key: every kind but a poem shares its last two, and nothing is shared by two ages, whose top steps differ.
 */
export function listRubricPoints({ age, kind }: { age: number; kind: WritingKind }): ReadyPoint[] {
  const band = getWritingBand(age);
  return kind === "poem" ? toOwn(band, kind) : [...toOwn(band, kind), ...toShared(band)];
}

const BANDS: readonly WritingBand[] = ["children", "youngTeens", "teens"];

/** Every one there is, what all texts are read for first. */
export const READY_POINTS: readonly (ReadyPoint & { kind: WritingKind | null })[] = BANDS.flatMap(
  (band) => [
    ...toShared(band).map((point) => ({ ...point, kind: null })),
    ...WRITING_KINDS.flatMap((kind) => toOwn(band, kind).map((point) => ({ ...point, kind }))),
  ],
);
