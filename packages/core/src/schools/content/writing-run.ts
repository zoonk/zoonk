import "server-only";
import { type ContentStage } from "@zoonk/db";
import { SHARED_LIBRARY } from "@zoonk/db/school-models";
import { type ItemPiece, type WritingKey } from "../../library/official-units/claim-writing";
import { type CoursePlace } from "../../library/official-units/place-course";
import { type SchoolUnitInput } from "../../library/official-units/school-unit-contract";
import { takeWriting } from "../../library/official-units/writing-rows";
import { readSharedLibrary } from "../access/shared-library";
import { nameCourse } from "./name-course";
import { toCategory } from "./subject-category";

/** A lesson from a teacher's own file, which the ordinary lesson writer writes from the file alone. */
export type OwnLessonRun = PieceRun & { kind: "ownLesson"; lessonId: string };

/** One piece this run writes: its row, and the school that pays for it, which may not be the other piece's. */
export type PieceRun = { schoolId?: string; writingId: string };

/** What's written of an official item, for everyone. */
export type WritingRun = {
  /** Whether what's written goes out at the cheaper price, hours later. */
  canWait: boolean;
  /** Null when somebody else has it, as `lessons`. */
  classPlan: PieceRun | null;
  /** The code its input names, with the item it stands for. */
  code: string;
  input: SchoolUnitInput;
  itemId: string;
  kind: "item";
  lessons: PieceRun | null;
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
  id: string;
  minutes: number;
  organizationId: string | null;
  stage: ContentStage | null;
  subjectKey: string;
};

function toPiece({ id, organizationId }: Pick<Claimed, "id" | "organizationId">): PieceRun {
  return { schoolId: organizationId ?? undefined, writingId: id };
}

function toInput({
  item,
  language,
  row,
}: {
  item: Awaited<ReturnType<typeof readItem>>;
  language: string;
  row: Claimed;
}): SchoolUnitInput {
  const { code, framework, position, text } = item;
  const { gradeKey, minutes, stage, subjectKey } = row;
  const [country = null] = framework.place?.split("-", 1) ?? [];

  return {
    analytics: toPiece(row),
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
    return { ...toPiece(first), kind: "ownLesson", lessonId: key.itemId };
  }

  const item = await readItem(key.itemId);

  const find = (piece: ItemPiece) => {
    const row = open.find((one) => one.piece === piece);
    return row ? toPiece(row) : null;
  };

  return {
    canWait: open.every((row) => row.canWait),
    classPlan: find("classPlan"),
    code: item.code ?? String(item.position),
    input: toInput({ item, language: key.language, row: first }),
    itemId: key.itemId,
    kind: "item",
    lessons: find("lessons"),
    place: {
      curriculumId: item.framework.id,
      gradeKey: first.gradeKey,
      subjectKey: first.subjectKey,
    },
    saved: Object.fromEntries(rows.flatMap(({ saved }) => Object.entries(saved ?? {}))),
  };
}
