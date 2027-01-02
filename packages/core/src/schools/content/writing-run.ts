import "server-only";
import { WRITING_KINDS } from "@zoonk/ai/tasks/schools/writing-task-schema";
import { type ContentStage, foundRow } from "@zoonk/db";
import { SHARED_LIBRARY } from "@zoonk/db/school-models";
import { findHeardLesson } from "../../library/items/heard-lesson";
import { type ItemPiece, type WritingKey } from "../../library/official-units/claim-writing";
import { type CoursePlace } from "../../library/official-units/place-course";
import { type SchoolUnitInput } from "../../library/official-units/school-unit-contract";
import { takeWriting } from "../../library/official-units/writing-rows";
import { type WritingTaskInput } from "../../library/official-units/writing-task";
import { readSharedLibrary } from "../access/shared-library";
import { listItemLessons } from "../library/item-lessons";
import { readName } from "../places/read-name";
import { listTextsFor } from "../reading/reading-texts";
import { getStageAge } from "../work/old-enough";
import { listRubricPoints } from "../writing/rubrics";
import { nameCourse } from "./name-course";
import { QUESTIONS_A_PRESS, findAskedQuestions } from "./question-work";
import { toCategory } from "./subject-category";

/**
 * One lesson the ordinary lesson writer writes: a teacher's own, from their file alone, or everyone's on a topic no
 * official item asks.
 */
export type OwnLessonRun = PieceRun & { isShared: boolean; kind: "ownLesson"; lessonId: string };

export type LanguageRun = PieceRun & {
  kind: "language";
  stage: "youngTeens" | null;
  language: string;
  targetLanguage: string;
  lessonId: string | null;
};

export type LevelTestRun = PieceRun & {
  kind: "levelTest";
  pair: { language: string; targetLanguage: string };
};

/** Questions on one skill, for readers of one age. */
export type QuestionsRun = PieceRun & {
  /** How many are still missing. */
  count: number;
  kind: "questions";
  /** What an earlier run paid for. */
  saved: Record<string, unknown>;
  stage: ContentStage | null;
  /** The skill, or the topic whose skills have to be found first. */
  on: { lessonId: string | null; skillId: string } | Pick<WritingRun, "code" | "input" | "itemId">;
};

/** One piece this run writes: its row, and the school that pays for it, which may not be the other piece's. */
export type PieceRun = { schoolId?: string; writingId: string };

export type ContentRun = LanguageRun | LevelTestRun | OwnLessonRun | QuestionsRun | WritingRun;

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
  /** Null when the item isn't about writing, or somebody else has it. */
  writingTask: (PieceRun & { input: Omit<WritingTaskInput, "unit"> }) | null;
};

async function readItem(itemId: string) {
  return readSharedLibrary((db) =>
    db.query.curriculumItems
      .findFirst({
        columns: { code: true, position: true, text: true },
        where: { id: itemId, schoolId: SHARED_LIBRARY },
        with: {
          framework: { columns: { id: true, place: true } },
          parent: { columns: { text: true }, with: { parent: { columns: { text: true } } } },
        },
      })
      .then(foundRow),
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

/** What only something to write needs: what's above the item, what each kind is read for, and our own texts. */
async function readTaskInput({
  item: { parent },
  language,
  stage,
}: {
  item: Awaited<ReturnType<typeof readItem>>;
  language: string;
  stage: ContentStage | null;
}): Promise<Omit<WritingTaskInput, "unit">> {
  const age = getStageAge(stage);

  const read = (name: Record<string, string>) =>
    readName({ language, languages: [language], name });

  const texts = await listTextsFor({ age, languages: [language] });

  return {
    readFor: WRITING_KINDS.map((kind) => ({
      kind,
      points: listRubricPoints({ age, kind }).map(({ criterion, description }) => ({
        criterion: read(criterion),
        description: read(description),
      })),
    })),
    shelf: texts.map(({ author, id, source, text, title }) => ({
      author,
      id,
      source,
      text,
      title,
    })),
    under: [parent?.text, parent?.parent?.text].filter((text) => text !== undefined),
  };
}

type Row = NonNullable<Awaited<ReturnType<typeof takeWriting>>>[number];

function readSaved(rows: readonly Row[]): Record<string, unknown> {
  return Object.fromEntries(rows.flatMap(({ saved }) => Object.entries(saved ?? {})));
}

/** One set, and nothing of another: what was written for an earlier one is in the bank. */
async function beginQuestions({
  key: { itemId, language, stage },
  row,
  rows,
}: {
  key: WritingKey;
  row: Row;
  rows: readonly Row[];
}): Promise<QuestionsRun> {
  const asked = await findAskedQuestions(itemId);

  const run = {
    ...toPiece(row),
    count: row.questions ?? QUESTIONS_A_PRESS,
    kind: "questions" as const,
    stage,
  };

  if (asked?.skillId) {
    const { skillId } = asked;

    const lessonId =
      stage === "firstReaders"
        ? await findHeardLesson({
            lessonIds: asked.itemId
              ? (await listItemLessons({ itemId: asked.itemId, language })).map(({ id }) => id)
              : [],
            skillId,
          })
        : null;

    return { ...run, on: { lessonId, skillId }, saved: readSaved([row]) };
  }

  const item = await readItem(itemId);

  return {
    ...run,
    on: {
      code: item.code ?? String(item.position),
      input: toInput({ item, language, row }),
      itemId,
    },
    // Its plan and its skills are the topic's, whoever had them found.
    saved: readSaved(rows),
  };
}

/**
 * Internal workflow bridge. What's left to write of an item, with everything an earlier run has of it. Null
 * when nothing is left, or when it failed so many times that a person has to look.
 */
export async function beginWriting(key: WritingKey): Promise<ContentRun | null> {
  const rows = await takeWriting(key);
  const open = (rows ?? []).filter(({ state }) => state === "writing");
  // Somebody is on the page for these, and they take a few minutes of what an item's other pieces do.
  const questions = open.find(({ piece }) => piece === "questions");

  if (rows && questions) {
    return beginQuestions({ key, row: questions, rows });
  }

  const [first] = open;

  if (!rows || !first) {
    return null;
  }

  if (first.piece === "levelTest") {
    return {
      ...toPiece(first),
      kind: "levelTest",
      pair: { language: key.language, targetLanguage: first.subjectKey },
    };
  }

  if (first.piece === "languageLesson") {
    return {
      ...toPiece(first),
      kind: "language",
      language: key.language,
      lessonId: first.minutes === 0 ? null : key.itemId,
      stage: key.stage === "youngTeens" ? "youngTeens" : null,
      targetLanguage: first.subjectKey,
    };
  }

  if (first.piece === "ownLesson" || first.piece === "topicLesson") {
    return {
      ...toPiece(first),
      isShared: first.piece === "topicLesson",
      kind: "ownLesson",
      lessonId: key.itemId,
    };
  }

  const item = await readItem(key.itemId);

  const find = (piece: ItemPiece) => {
    const row = open.find((one) => one.piece === piece);
    return row ? toPiece(row) : null;
  };

  const { language, stage } = key;
  const task = find("writingTask");

  return {
    canWait: open.every((row) => row.canWait),
    classPlan: find("classPlan"),
    code: item.code ?? String(item.position),
    input: toInput({ item, language, row: first }),
    itemId: key.itemId,
    kind: "item",
    lessons: find("lessons"),
    place: {
      curriculumId: item.framework.id,
      gradeKey: first.gradeKey,
      subjectKey: first.subjectKey,
    },
    saved: readSaved(rows),
    writingTask: task && { ...task, input: await readTaskInput({ item, language, stage }) },
  };
}
