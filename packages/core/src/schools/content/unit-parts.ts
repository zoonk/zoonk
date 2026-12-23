import {
  type CurriculumItem,
  type CurriculumPart,
  type LessonCurriculum,
} from "@zoonk/ai/tasks/_utils/lesson-curriculum";
import { type SchoolUnit, type SchoolUnitItem } from "@zoonk/ai/tasks/schools/school-unit-schema";
import { type TaughtPart, type TaughtProof, type TeachingPlan } from "./school-unit-contract";

/** What one lesson owes the curriculum: its parts, and the whole text of the items they're from. */
export function toLessonCurriculum({
  items,
  lesson,
  unit,
}: {
  items: readonly CurriculumItem[];
  /** From 0. */
  lesson: number;
  unit: SchoolUnit;
}): LessonCurriculum {
  const parts: CurriculumPart[] = unit.items.flatMap(({ code, parts: asked }) =>
    asked.filter((part) => part.lesson === lesson + 1).map(({ asks }) => ({ asks, code })),
  );

  const codes = new Set(parts.map(({ code }) => code));

  return { items: items.filter(({ code }) => codes.has(code)), parts };
}

export function toTaughtParts({ code, unit }: { code: string; unit: SchoolUnit }): TaughtPart[] {
  const item = unit.items.find((entry) => entry.code === code);

  return (item?.parts ?? []).map(({ asks, inClass, lesson }) => ({ asks, code, inClass, lesson }));
}

function coversAll({
  item: { code, parts },
  proofs,
}: {
  item: SchoolUnitItem;
  proofs: readonly TaughtProof[];
}): boolean {
  return parts.every(({ asks }) =>
    proofs.some((proof) => proof.isTaught && proof.code === code && proof.asks === asks),
  );
}

/**
 * An item is written when checked lessons teach all of it, or a checked plan does. Sharing a skill
 * proves nothing: two items can ask for one skill and a lesson teach only the piece of one.
 */
export function findMissingItems({
  items,
  lessonProofs,
  plans,
}: {
  items: SchoolUnit["items"];
  /** Of the lessons that are ready. */
  lessonProofs: readonly TaughtProof[];
  plans: readonly TeachingPlan[];
}): string[] {
  const planProofs = plans
    .filter(({ status }) => status === "ready")
    .flatMap(({ proofs }) => proofs);

  return items
    .filter(
      (item) =>
        !coversAll({ item, proofs: lessonProofs }) && !coversAll({ item, proofs: planProofs }),
    )
    .map(({ code }) => code);
}
