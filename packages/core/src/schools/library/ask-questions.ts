import "server-only";
import { type ContentStage } from "@zoonk/db/enums";
import { chunk } from "@zoonk/utils/chunk";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { countTestQuestions } from "../../library/items/practice-bank";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { type askSchool } from "../access/run-school-capability";
import { type SchoolTarget } from "../access/targets";
import { readContentState } from "../content/content-state";
import { waitsForPlan } from "../content/get-item-wait";
import {
  type AskedQuestions,
  QUESTIONS_A_PRESS,
  findAskedQuestions,
  hasEndedSince,
  listQuestionWriting,
  readAskedAt,
  toQuestionsKind,
} from "../content/question-work";
import { finishSchoolWork, oweSchoolWork } from "../due/school-due";
import { startWritingLessons } from "../due/start-due-work";
import { pickStage } from "../work/old-enough";

/** A path asks for what several students need at once. */
const MOST_ASKED = 12;
/** As many of a skill as a test ever looks at. */
const MOST_QUESTIONS_OF_SKILL = 40;

/** The class they're for, or the school, for whoever plans for all of it. */
const aboutSchema = z.union([
  z.strictObject({ classSubjectId: uuidSchema() }),
  z.strictObject({ schoolId: uuidSchema() }),
]);

export type AskedFor = z.output<typeof aboutSchema>;

/** Skills, or topics nobody has found a skill for yet. */
const idsSchema = z.array(uuidSchema()).min(1).max(MOST_ASKED);

const askedSchema = {
  about: aboutSchema,
  /** How old whoever is asked them is. */
  age: z.int().min(0),
  ids: idsSchema,
};

function toTarget({ about }: { about: AskedFor }): SchoolTarget {
  return "classSubjectId" in about
    ? { classSubject: about.classSubjectId }
    : { school: about.schoolId };
}

type Found = { asked: AskedQuestions; id: string; rows: Writing };
type Writing = Awaited<ReturnType<typeof listQuestionWriting>>;

/** What's everyone's about each: what it is, and every set somebody had written. */
async function findEach({
  ids,
  stage,
  topicId,
}: {
  ids: readonly string[];
  stage: ContentStage | null;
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
            ids: [...new Set([id, asked.skillId ?? id, topicId ?? id])],
            language: asked.language,
            stage,
          }),
        }
      );
    }),
  );
}

async function loadAsked({ age, ids }: { age: number; ids: readonly string[] }) {
  const stage = pickStage(age);

  if (stage === undefined) {
    return null;
  }

  const each = await findEach({ ids, stage });

  const counted = await countTestQuestions(
    each.flatMap((found) => found?.asked.skillId ?? []).toSorted(),
  );

  const countOf = (skillId: string | null) =>
    counted
      .filter((kind) => kind.skillId === skillId && kind.stage === stage)
      .reduce((sum, { count }) => sum + count, 0);

  return {
    each: each.map(
      (found) =>
        found && { ...found, hasEnough: countOf(found.asked.skillId) >= MOST_QUESTIONS_OF_SKILL },
    ),
    stage,
  };
}

/**
 * Three more questions on each of these, for everyone, written once however many teachers ask at the same moment.
 * It owes them, and the school's plan pays as it does for a lesson.
 */
export const askQuestions = defineSchoolChange({
  area: "teaching",
  input: z.strictObject(askedSchema),
  load: loadAsked,
  name: "askQuestions",
  needsLessons: true,
  output: z.object({}),
  run: async ({ db, loaded, now }) => {
    if (!loaded) {
      return refuse("tooYoung");
    }

    const { each, stage } = loaded;
    const found = each.filter((one) => one !== null);

    if (found.length < each.length) {
      return refuse("notThere");
    }

    const wanted = found.filter(({ hasEnough }) => !hasEnough);

    if (wanted.length === 0) {
      return refuse("enoughQuestions");
    }

    const kind = toQuestionsKind(stage);
    const askedAt = await readAskedAt(db, { kind, rowIds: wanted.map(({ id }) => id) });

    for (const { id, rows } of wanted) {
      const since = askedAt.get(id);

      // What's still on its way is what they're asking for. One that's over is asked for again from now.
      if (!since || hasEndedSince(rows, since)) {
        // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
        await finishSchoolWork(db, { kind, rowId: id });
        // oxlint-disable-next-line no-await-in-loop -- See above.
        await oweSchoolWork(db, { dueAt: now, kind, rowId: id });
      }
    }

    return { after: { skills: wanted.length }, before: null, output: {} };
  },
  starts: () => startWritingLessons(),
  target: toTarget,
});

/** What a school asked for that isn't there yet, and whether this person may ask. */
export const seeAskedQuestions = defineSchoolRead({
  area: "teaching",
  input: z.strictObject(askedSchema),
  name: "seeAskedQuestions",
  needsLessons: true,
  output: z.object({
    /** When each was asked for, by its id. Those that aren't on their way aren't here. */
    askedAt: z.record(z.string(), z.date()),
    mayAsk: z.boolean(),
    schoolId: z.string(),
  }),
  run: async ({ db, may, school }, { age, ids }) => {
    const stage = pickStage(age);

    return {
      askedAt:
        stage === undefined
          ? {}
          : Object.fromEntries(
              await readAskedAt(db, { kind: toQuestionsKind(stage), rowIds: ids }),
            ),
      mayAsk: stage !== undefined && may("change", "teaching"),
      schoolId: school.id,
    };
  },
  target: toTarget,
});

/**
 * `failed`: the last ones didn't pass their checks, and asking again may. `needsPlan`: they're written once the
 * school picks a plan. `stopped`: the lesson they'd come from waits for our team.
 */
const STATES = ["writing", "none", "needsPlan", "stopped", "failed"] as const;
type QuestionsState = (typeof STATES)[number];

type QuestionsWriting = {
  mayAsk: boolean;
  /** By the id that was asked about. */
  states: Record<string, QuestionsState>;
};

/** What a press on some skills or topics sends, and where what it asked for is. */
export type QuestionsMaking = {
  about: AskedFor;
  age: number;
  /** How many questions that is. */
  count: number;
  ids: string[];
  mayAsk: boolean;
  state: QuestionsState;
};

const NOT_HERE: QuestionsWriting = { mayAsk: false, states: {} };

/**
 * The same for all that one button makes: on their way while any is, and then those nobody has asked for. Null where
 * nobody writes any: a school's own topic, or a child too young.
 */
export async function getQuestionsMaking({
  about,
  age,
  ask,
  ids: asked,
  topicId,
}: {
  about: AskedFor | null;
  age: number | null;
  ask: typeof askSchool;
  ids: readonly string[];
  topicId?: string | null;
}): Promise<QuestionsMaking | null> {
  if (!about || age === null) {
    return null;
  }

  const { mayAsk, states } = await getQuestionsWriting({ about, age, ask, ids: asked, topicId });
  const state = STATES.find((one) => asked.some((id) => states[id] === one));
  const ids = asked.filter((id) => states[id] === state);
  return state ? { about, age, count: ids.length * QUESTIONS_A_PRESS, ids, mayAsk, state } : null;
}

/** The same for as many as somebody needs at once, by id. */
export async function getQuestionStates({
  ids,
  ...asked
}: Parameters<typeof getQuestionsWriting>[0]): Promise<QuestionsWriting["states"]> {
  const each = await Promise.all(
    chunk([...new Set(ids)], MOST_ASKED).map((some) =>
      getQuestionsWriting({ ...asked, ids: some }),
    ),
  );

  return Object.fromEntries(each.flatMap(({ states }) => Object.entries(states)));
}

async function isLessonStopped({ itemId, language }: AskedQuestions): Promise<boolean> {
  if (!itemId) {
    return false;
  }

  const state = await readContentState({ itemIds: [itemId], language, stage: "firstReaders" });
  return state.get(itemId)?.lessons === "stopped";
}

/** Where the questions of each of these are, for every screen that has the button. */
export async function getQuestionsWriting({
  about,
  age,
  ask,
  ids,
  topicId,
}: {
  about: AskedFor;
  age: number | null;
  /** `askSchool` for a page, which keeps it, or `askSchoolNow` for an action, which has nowhere to. */
  ask: typeof askSchool;
  ids: readonly string[];
  /** Whose page it is. Its first questions are the topic's own until they're there, and its skills come before them. */
  topicId?: string | null;
}): Promise<QuestionsWriting> {
  const stage = age === null ? undefined : pickStage(age);

  if (age === null || stage === undefined || ids.length === 0) {
    return NOT_HERE;
  }

  const shown = [...new Set(ids)].slice(0, MOST_ASKED);
  const answer = await ask(seeAskedQuestions, { about, age, ids: shown });

  if (answer.status !== "ready") {
    return NOT_HERE;
  }

  const { askedAt, mayAsk, schoolId } = answer.data;

  const [each, needsPlan] = await Promise.all([
    findEach({ ids: shown, stage, topicId }),
    waitsForPlan({ pieces: ["questions"], schoolId }),
  ]);

  const states = await Promise.all(
    each.map(async (found): Promise<[string, QuestionsState][]> => {
      if (!found) {
        return [];
      }

      const { asked, id, rows } = found;
      const since = askedAt[id];

      if (
        rows.some(({ state }) => state === "writing") ||
        (since && !needsPlan && !hasEndedSince(rows, since))
      ) {
        return [[id, "writing"]];
      }

      if (needsPlan) {
        return [[id, "needsPlan"]];
      }

      if (stage === "firstReaders" && (await isLessonStopped(asked))) {
        return [[id, "stopped"]];
      }

      const latest = rows.toSorted(
        (a, b) => (b.endedAt?.getTime() ?? 0) - (a.endedAt?.getTime() ?? 0),
      )[0];

      return [[id, latest?.state === "stopped" ? "failed" : "none"]];
    }),
  );

  return { mayAsk, states: Object.fromEntries(states.flat()) };
}
