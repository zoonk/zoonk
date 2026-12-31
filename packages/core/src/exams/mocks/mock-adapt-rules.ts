import { isPastLuck } from "../../plans/path/exam-knowledge";
import { fallsShort } from "../scoring/mock-points";
import { type MockResult } from "./mock-contract";

/** Matches the chapter test-out requirement of one answer per two skipped lessons. */
const LESSONS_PER_ANSWER = 2;

const MIN_PART_QUESTIONS = 5;

type PlanItemSkills = { skillIds: string[]; status: string };

/** `lessonCount`: a topic nobody has outlined yet is one row for all its lessons. */
type CountedItem = PlanItemSkills & { lessonCount: number };

/** By topic, the chance of guessing each of the questions the mock asked on it. */
export type TopicChances = ReadonlyMap<string, readonly number[]>;

export function listPerfectTopics({ topics }: Pick<MockResult, "topics">): MockResult["topics"] {
  return topics.filter((topic) => topic.total > 0 && topic.correct === topic.total);
}

function getAcedTopics({
  chances,
  result,
}: {
  chances: TopicChances;
  result: Pick<MockResult, "topics">;
}): Map<string, number> {
  return new Map(
    listPerfectTopics(result).flatMap(({ skillId, total }) =>
      isPastLuck(chances.get(skillId) ?? []) ? [[skillId, total] as const] : [],
    ),
  );
}

function isTodoTeaching(item: PlanItemSkills, skillId: string): boolean {
  return item.status === "todo" && item.skillIds.includes(skillId);
}

export function sumLessons(items: readonly Pick<CountedItem, "lessonCount">[]): number {
  return items.reduce((sum, { lessonCount }) => sum + lessonCount, 0);
}

export function getAcedSkillIds({
  chances,
  items,
  result,
}: {
  chances: TopicChances;
  items: readonly CountedItem[];
  result: Pick<MockResult, "topics">;
}): Set<string> {
  const aced = getAcedTopics({ chances, result });

  return new Set(
    [...aced].flatMap(([skillId, answers]) => {
      const lessons = sumLessons(items.filter((item) => isTodoTeaching(item, skillId)));
      return lessons <= answers * LESSONS_PER_ANSWER ? [skillId] : [];
    }),
  );
}

export function findSkippableItems<TItem extends PlanItemSkills>({
  aced,
  items,
}: {
  aced: ReadonlySet<string>;
  items: readonly TItem[];
}): TItem[] {
  return items.filter(
    (item) =>
      item.status === "todo" &&
      item.skillIds.length > 0 &&
      item.skillIds.every((skillId) => aced.has(skillId)),
  );
}

/** A verdict covers the whole test; a projection needs as many of its questions as a subject does. */
export function listShortParts({
  areas,
  points,
}: Pick<MockResult, "areas" | "points">): Set<string> {
  const questions = (part: string) =>
    areas.reduce((sum, area) => (area.part === part ? sum + area.total : sum), 0);

  return new Set(
    points?.parts.flatMap((part) =>
      fallsShort(part) && (part.met !== null || questions(part.name) >= MIN_PART_QUESTIONS)
        ? [part.name]
        : [],
    ),
  );
}
