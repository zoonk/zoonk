import "server-only";
import { type ContentStage } from "@zoonk/db";
import { SHARED_LIBRARY } from "@zoonk/db/school-models";
import { type ContentAnalytics } from "../../library/generation/content-analytics";
import { type ItemPiece, type WritingKey } from "../../library/official-units/claim-writing";
import { type CoursePlace } from "../../library/official-units/place-course";
import { type SchoolUnitInput } from "../../library/official-units/school-unit-contract";
import { takeWriting } from "../../library/official-units/writing-rows";
import { readSharedLibrary } from "../access/shared-library";
import { nameCourse } from "./name-course";
import { toCategory } from "./subject-category";

/** A lesson from a teacher's own file, which the ordinary lesson writer writes from the file alone. */
export type OwnLessonRun = {
  analytics: ContentAnalytics;
  kind: "ownLesson";
  lessonId: string;
  writingId: string;
};

/** What's written of an official item, for everyone. */
export type WritingRun = {
  /** Whether what's written goes out at the cheaper price, hours later. */
  canWait: boolean;
  /** The row of each piece this run writes. Null when somebody else has it. */
  classPlanId: string | null;
  /** The code its input names, with the item it stands for. */
  code: string;
  input: SchoolUnitInput;
  itemId: string;
  kind: "item";
  lessonsId: string | null;
  /** The course its lessons go in. */
  place: CoursePlace;
  /** What an earlier run paid for, whichever piece it was for. */
  saved: Record<string, unknown>;
};

async function readItem(itemId: string) {
  return readSharedLibrary((db) =>
    db.curriculumItem.findFirstOrThrow({
      select: {
        code: true,
        framework: { select: { id: true, place: true } },
        position: true,
        text: true,
      },
      where: { id: itemId, schoolId: SHARED_LIBRARY },
    }),
  );
}

type Claimed = {
  gradeKey: string;
  minutes: number;
  organizationId: string | null;
  stage: ContentStage | null;
  subjectKey: string;
};

function toInput({
  id,
  item,
  language,
  row: { gradeKey, minutes, organizationId, stage, subjectKey },
}: {
  id: string;
  item: Awaited<ReturnType<typeof readItem>>;
  language: string;
  row: Claimed;
}): SchoolUnitInput {
  const { code, framework, position, text } = item;
  const [country = null] = framework.place?.split("-", 1) ?? [];

  return {
    analytics: { schoolId: organizationId ?? undefined, writingId: id },
    category: toCategory(subjectKey),
    country,
    ...nameCourse({ gradeKey, language, placeCode: framework.place, subjectKey }),
    items: [{ code: code ?? String(position), examples: null, explanation: null, text }],
    language,
    minutes,
    stage,
  };
}

/**
 * Internal workflow bridge. What's left to write of an item, with everything an earlier run has of it. Null
 * when nothing is left, or when it failed so many times that a person has to look.
 */
export async function beginWriting(key: WritingKey): Promise<OwnLessonRun | WritingRun | null> {
  const rows = await takeWriting(key);
  const open = (rows ?? []).filter(({ state }) => state === "writing");
  const [first] = open;

  if (!rows || !first) {
    return null;
  }

  if (first.piece === "ownLesson") {
    return {
      analytics: { schoolId: first.organizationId ?? undefined, writingId: first.id },
      kind: "ownLesson",
      lessonId: key.itemId,
      writingId: first.id,
    };
  }

  const item = await readItem(key.itemId);

  const idOf = (piece: ItemPiece) => open.find((row) => row.piece === piece)?.id ?? null;

  return {
    canWait: open.every((row) => row.canWait),
    classPlanId: idOf("classPlan"),
    code: item.code ?? String(item.position),
    input: toInput({ id: first.id, item, language: key.language, row: first }),
    itemId: key.itemId,
    kind: "item",
    lessonsId: idOf("lessons"),
    place: {
      curriculumId: item.framework.id,
      gradeKey: first.gradeKey,
      subjectKey: first.subjectKey,
    },
    saved: Object.fromEntries(rows.flatMap(({ saved }) => Object.entries(saved ?? {}))),
  };
}
