import "server-only";
import { type ContentPiece, type ContentStage } from "@zoonk/db";
import { SHARED_LIBRARY } from "@zoonk/db/school-models";
import { type WritingKey } from "../../library/official-units/claim-writing";
import { type SchoolUnitInput } from "../../library/official-units/school-unit-contract";
import { takeWriting } from "../../library/official-units/writing-rows";
import { readSharedLibrary } from "../access/shared-library";
import { findPlace } from "../places/find-place";
import { readName } from "../places/read-name";
import { toCategory } from "./subject-category";

const DEFAULT_PLACE = "default";

export type WritingRun = {
  /** Whether what's written goes out at the cheaper price, hours later. */
  canWait: boolean;
  /** The row of each piece this run writes. Null when somebody else has it. */
  classPlanId: string | null;
  /** The code its input names, with the item it stands for. */
  code: string;
  curriculumId: string;
  gradeKey: string;
  input: SchoolUnitInput;
  itemId: string;
  lessonsId: string | null;
  /** What an earlier run paid for, whichever piece it was for. */
  saved: Record<string, unknown>;
  subjectKey: string;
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

/** A grade and a subject as their own country names them. */
function nameCourse({
  gradeKey,
  language,
  placeCode,
  subjectKey,
}: {
  gradeKey: string;
  language: string;
  placeCode: string | null;
  subjectKey: string;
}) {
  const { languages, stages, subjects } = findPlace({ code: placeCode ?? DEFAULT_PLACE });
  const grade = stages.flatMap(({ grades }) => grades).find(({ key }) => key === gradeKey);
  const subject = subjects.find(({ key }) => key === subjectKey);

  return {
    grade: grade ? readName({ language, languages, name: grade.name }) : gradeKey,
    subject: subject ? readName({ language, languages, name: subject.name }) : subjectKey,
  };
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
export async function beginWriting(key: WritingKey): Promise<WritingRun | null> {
  const rows = await takeWriting(key);
  const open = (rows ?? []).filter(({ state }) => state === "writing");
  const [first] = open;

  if (!rows || !first) {
    return null;
  }

  const item = await readItem(key.itemId);

  const idOf = (piece: ContentPiece) => open.find((row) => row.piece === piece)?.id ?? null;

  return {
    canWait: open.every((row) => row.canWait),
    classPlanId: idOf("classPlan"),
    code: item.code ?? String(item.position),
    curriculumId: item.framework.id,
    gradeKey: first.gradeKey,
    input: toInput({ id: first.id, item, language: key.language, row: first }),
    itemId: key.itemId,
    lessonsId: idOf("lessons"),
    saved: Object.fromEntries(rows.flatMap(({ saved }) => Object.entries(saved ?? {}))),
    subjectKey: first.subjectKey,
  };
}
