import "server-only";
import { chunk } from "@zoonk/utils/chunk";
import { type askSchool } from "../access/run-school-capability";
import { readContentState } from "../content/content-state";
import { waitsForPlan } from "../content/get-item-wait";
import {
  type AskedQuestions,
  QUESTIONS_A_PRESS,
  findQuestionWriting,
  hasEndedSince,
} from "../content/question-work";
import { pickStage } from "../work/old-enough";
import { type AskedFor, MOST_ASKED, seeAskedForRound, seeAskedQuestions } from "./ask-questions";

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

  const answer = await ("roundTestId" in about
    ? ask(seeAskedForRound, { about, age, ids: shown })
    : ask(seeAskedQuestions, { about, age, ids: shown }));

  if (answer.status !== "ready") {
    return NOT_HERE;
  }

  const { askedAt, mayAsk, schoolId } = answer.data;

  const [each, needsPlan] = await Promise.all([
    findQuestionWriting({ ids: shown, stage, topicId }),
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
