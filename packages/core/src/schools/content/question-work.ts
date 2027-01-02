import "server-only";
import { type ContentStage } from "@zoonk/db/enums";
import { SHARED_LIBRARY } from "@zoonk/db/school-models";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { countHeardSince, findHeardLesson } from "../../library/items/heard-lesson";
import { readTestSkill } from "../../library/items/practice-bank";
import { listClaimed } from "../../library/official-units/writing-rows";
import { type SchoolsDb } from "../access/in-schools";
import { readSharedLibrary } from "../access/shared-library";
import { workInSchool } from "../access/work-in-school";
import { type QuestionsKind, type TakenWork } from "../due/school-due";
import { STAGES } from "../work/old-enough";
import { type Wish } from "./claim-wishes";
import { findPayment } from "./content-payment";
import { readContentState } from "./content-state";

/** What one press makes. */
export const QUESTIONS_A_PRESS = 3;
/** A lesson is as long as its topic, whatever the class's hour. */
const LESSON_MINUTES = 10;

export function toQuestionsKind(stage: ContentStage | null): QuestionsKind {
  return `writeQuestions:${stage ?? "everyoneElse"}`;
}

export const QUESTION_KINDS = STAGES.map((stage) => toQuestionsKind(stage));

export function isQuestionsKind(kind: string): kind is QuestionsKind {
  return QUESTION_KINDS.some((one) => one === kind);
}

/** What was pressed: a skill, or a topic of everyone's. */
export type AskedQuestions = {
  /** The topic it's from, which a child who can't read needs a lesson of first. */
  itemId: string | null;
  gradeKey: string;
  language: string;
  /** Null for a topic nobody found a skill for yet. */
  skillId: string | null;
  subjectKey: string;
};

const PLACED = {
  columns: { gradeKeys: true, id: true, subjectKeys: true },
  with: { framework: { columns: { language: true } }, skills: { columns: { skillId: true } } },
} as const;

/** Null for what isn't open to everyone, so nobody has a school's own words written from. */
export async function findAskedQuestions(id: string): Promise<AskedQuestions | null> {
  const [skill, items] = await Promise.all([
    readTestSkill(id),
    readSharedLibrary((library) =>
      library.query.curriculumItems.findMany({
        ...PLACED,
        limit: 1,
        orderBy: { position: "asc" },
        where: {
          OR: [{ id }, { skills: { skillId: id } }],
          // A code of an exam's list asks about topics, and it's each of them that's written for.
          framework: { isExam: false },
          schoolId: SHARED_LIBRARY,
        },
      }),
    ),
  ]);

  const [item] = items;

  if (!skill && !item) {
    return null;
  }

  return {
    gradeKey: item?.gradeKeys[0] ?? "",
    itemId: item?.id ?? null,
    language: skill?.language ?? item?.framework.language ?? "",
    skillId: skill?.id ?? item?.skills[0]?.skillId ?? null,
    subjectKey: item?.subjectKeys[0] ?? "",
  };
}

type Work = Pick<TakenWork, "kind" | "rowId">;
type Writing = Awaited<ReturnType<typeof listClaimed>>[number];

/** When a school asked, by what it asked for. Empty once it has what it waited for. */
export async function readAskedAt(
  client: SchoolsDb,
  { kind, rowIds }: { kind: QuestionsKind; rowIds: readonly string[] },
): Promise<Map<string, Date>> {
  const rows = await client.query.schoolDues.findMany({
    columns: { createdAt: true, rowId: true },
    where: { kind, rowId: { in: [...rowIds] } },
  });

  return new Map(rows.map(({ createdAt, rowId }) => [rowId, createdAt]));
}

/** Every set of questions somebody had written on these, for one age. */
async function listQuestionWriting({
  ids,
  language,
  stage,
}: {
  ids: readonly string[];
  language: string;
  stage: ContentStage | null;
}): Promise<Writing[]> {
  const rows = await listClaimed({ itemIds: ids, language, stage });
  return rows.filter(({ piece }) => piece === "questions");
}

type Found = { asked: AskedQuestions; id: string; rows: Writing[] };

/** What's everyone's about each: what it is, and every set somebody had written. */
export async function findQuestionWriting({
  ids,
  stage,
  topicId,
}: {
  ids: readonly string[];
  stage: ContentStage | null;
  /** Whose first questions are its own until they're there, and its skills come before them. */
  topicId?: string | null;
}): Promise<(Found | null)[]> {
  return Promise.all(
    [...new Set(ids)].map(async (id) => {
      const asked = await findAskedQuestions(id);

      return (
        asked && {
          asked,
          id,
          rows: await listQuestionWriting({
            // A topic's first questions are on a skill found on the way, which somebody may ask about meanwhile.
            ids: [...new Set([id, asked.skillId ?? id, asked.itemId ?? id, topicId ?? id])],
            language: asked.language,
            stage,
          }),
        }
      );
    }),
  );
}

/** Whether a set that was asked for then is over, whoever's it was. */
export function hasEndedSince(rows: readonly Writing[], askedAt: Date): boolean {
  return rows.some(({ endedAt }) => endedAt !== null && endedAt >= askedAt);
}

type Answer = { waitsFor: "money" | "nothing" | "soon"; wishes: Wish[] };
const NOTHING: Answer = { waitsFor: "nothing", wishes: [] };
const SOON: Answer = { waitsFor: "soon", wishes: [] };

type Need = { itemId: string; pieces: ("lessons" | "questions")[]; questions?: number };

/**
 * A child who doesn't read yet is asked what a lesson showed, so the lesson comes first. Its own questions that stand
 * alone are in the bank once it's drawn, and only what's still missing is written.
 */
async function findHeardNeed({
  asked: { itemId, language, skillId },
  askedAt,
}: {
  asked: AskedQuestions;
  askedAt: Date;
}): Promise<Need | "nothing" | "soon"> {
  const links = itemId
    ? await readSharedLibrary((library) =>
        library.query.curriculumItemLessons.findMany({
          columns: { lessonId: true },
          where: { checkedAt: { isNotNull: true }, itemId },
        }),
      )
    : [];

  const lessonId =
    skillId && (await findHeardLesson({ lessonIds: links.map((link) => link.lessonId), skillId }));

  const state = itemId
    ? await readContentState({ itemIds: [itemId], language, stage: "firstReaders" })
    : null;

  const lessons = itemId ? (state?.get(itemId)?.lessons ?? "none") : "none";

  // Its pictures may still be on their way, and its questions with them.
  if (lessons === "writing") {
    return "soon";
  }

  if (!lessonId || !skillId) {
    return itemId && lessons === "none" ? { itemId, pieces: ["lessons"] } : "nothing";
  }

  const missing = QUESTIONS_A_PRESS - (await countHeardSince({ since: askedAt, skillId }));
  return missing > 0 ? { itemId: skillId, pieces: ["questions"], questions: missing } : "nothing";
}

/** What the questions a teacher asked for still need. */
export async function wishForQuestions({
  now,
  work: { kind, rowId, schoolId },
}: {
  now: Date;
  work: Work & { schoolId: string };
}): Promise<Answer> {
  const stage = STAGES.find((one) => toQuestionsKind(one) === kind);

  if (stage === undefined) {
    return NOTHING;
  }

  const [asked, found] = await Promise.all([
    findAskedQuestions(rowId),
    workInSchool(schoolId, async ({ db: client, school }) => ({
      askedAt: (await readAskedAt(client, { kind: toQuestionsKind(stage), rowIds: [rowId] })).get(
        rowId,
      ),
      school,
    })),
  ]);

  if (!asked || !found?.askedAt) {
    return NOTHING;
  }

  const { askedAt, school } = found;
  const { gradeKey, itemId, language, skillId, subjectKey } = asked;

  const rows = await listQuestionWriting({
    ids: [...new Set([rowId, skillId ?? rowId, itemId ?? rowId])],
    language,
    stage,
  });

  if (rows.some(({ state }) => state === "writing")) {
    return SOON;
  }

  if (hasEndedSince(rows, askedAt)) {
    return NOTHING;
  }

  const need: Need | "nothing" | "soon" =
    stage === "firstReaders"
      ? await findHeardNeed({ asked, askedAt })
      : { itemId: skillId ?? itemId ?? rowId, pieces: ["questions"], questions: QUESTIONS_A_PRESS };

  if (typeof need === "string") {
    return need === "soon" ? SOON : NOTHING;
  }

  const payment = await findPayment({ now, school });

  if (!payment) {
    return { waitsFor: "money", wishes: [] };
  }

  return {
    waitsFor: "soon",
    wishes: [
      {
        canWait: false,
        items: [{ ...need, gradeKey, language, minutes: LESSON_MINUTES, stage, subjectKey }],
        // Its teacher is waiting for it.
        neededOn: getIsoDay({ now, timeZone: "UTC" }),
        payment,
      },
    ],
  };
}
