import "server-only";
import { getSkillNameRows, toIdKey } from "../../library/_utils/shared-rows";
import { askSchool, askSchoolNow } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { type AskedFor } from "../library/ask-questions";
import { countAskable, findYoungestAsked } from "../library/count-questions";
import { listSkillsBehind } from "../library/exam-lists";
import { type FoundItem, findInLibrary } from "../library/find-in-library";
import { type QuestionsMaking, getQuestionsMaking } from "../library/questions-making";
import { readLibraryItem } from "../library/teaching-tracks";
import { readAnswerPair } from "../work/grade-question";
import { copyBankQuestions } from "../work/practice-questions";
import { seeToGive } from "../work/see-to-give";
import { listCandidates } from "./list-candidates";
import { seeTest } from "./see-test";
import { showAsked } from "./show-asked";
import { QUESTIONS_AT_ONCE } from "./test-rules";
import { type SeenTest } from "./test-schema";

export const MOST_TOPICS = 8;

type BankQuestion = Pick<
  SeenTest["questions"][number],
  "isHeard" | "language" | "support" | "text"
> & {
  /** What it can be answered with, or the one right answer of a question with nothing to pick. */
  choices: Omit<SeenTest["questions"][number]["choices"][number], "count">[];
  itemId: string;
};

export type QuestionBank = {
  hasMore: boolean;
  /** More on the skill that was picked, or the first on a topic that has none. Null where nobody writes any. */
  making: QuestionsMaking | null;
  /** On the skill that was picked, with those the class wasn't asked first. */
  questions: BankQuestion[];
  skillId: string | null;
  skills: { id: string; name: string }[];
};

/** Some of the bank's questions on one of these skills, to read with their answers. */
export async function readQuestionBank({
  about = null,
  age,
  ask,
  asked = [],
  examBlueprintId = null,
  most = QUESTIONS_AT_ONCE,
  skillId: picked,
  skillIds,
  topicId = null,
  used = [],
}: {
  /** Whom more would be written for. */
  about?: AskedFor | null;
  /** The youngest who'd be asked. Null for nobody in particular. */
  age: number | null;
  /** `askSchool` for a page, or `askSchoolNow` for an action. */
  ask: typeof askSchool;
  /** What the class was asked before, which goes last. */
  asked?: readonly string[];
  examBlueprintId?: string | null;
  most?: number;
  skillId?: string;
  skillIds: readonly string[];
  /** The topic they're about, which is asked for itself while nobody found it a skill. */
  topicId?: string | null;
  /** What's in the test already, which stays out. */
  used?: readonly string[];
}): Promise<QuestionBank> {
  const skillId = skillIds.find((id) => id === picked) ?? skillIds[0] ?? null;

  const [names, making, candidates] = await Promise.all([
    getSkillNameRows(toIdKey(skillIds)),
    getQuestionsMaking({
      about,
      age,
      ask,
      ids: [skillId ?? topicId].filter((id) => id !== null),
      topicId,
    }),
    age === null || skillId === null
      ? []
      : listCandidates({ age, examBlueprintId, skillIds: [skillId] }),
  ]);

  const free = candidates.filter(({ id }) => !used.includes(id));

  const inOrder = [
    ...free.filter(({ id }) => !asked.includes(id)),
    ...free.filter(({ id }) => asked.includes(id)),
  ];

  const copied = await copyBankQuestions(inOrder.slice(0, most).map(({ id }) => id));

  return {
    hasMore: inOrder.length > most,
    making,
    questions: copied.map(({ question }) => {
      const { choices, ...shown } = showAsked(question);

      const { right } = readAnswerPair({ answer: null, question });

      return {
        choices: choices.length > 0 ? choices : [{ isRight: true, picture: null, text: right }],
        itemId: question.itemId ?? "",
        language: question.language,
        ...shown,
      };
    }),
    skillId,
    skills: skillIds.flatMap((id) => {
      const name = names.find((row) => row.id === id)?.name;
      return name ? [{ id, name }] : [];
    }),
  };
}

/**
 * The skills behind an official code, those with the most to ask first, for these students or whoever somebody wrote
 * for. None for a topic nobody has written anything of.
 */
export async function listAskableSkills({
  age: asked,
  itemId,
}: {
  age: number | null;
  itemId: string;
}): Promise<{ age: number | null; questions: number; skillIds: string[] }> {
  const [behind] = await listSkillsBehind([itemId]);
  const all = behind?.skillIds ?? [];
  const age = asked ?? (await findYoungestAsked(all));

  const counted = await countAskable({
    ageOf: () => age,
    items: all.map((id) => ({ id, skillIds: [id] })),
  });

  const askable = counted.toSorted((a, b) => Number(b.questions > 0) - Number(a.questions > 0));

  return {
    age,
    questions: askable.reduce((sum, { questions }) => sum + questions, 0),
    skillIds: askable.map(({ id }) => id),
  };
}

export type ItemQuestions = {
  /** Null for whoever has no class to give a test about it. */
  addsTo: {
    classSubjectId: string;
    /** The test they're making for that class. Null when the first question starts one. */
    draft: { id: string; itemIds: string[]; title: string } | null;
  } | null;
  bank: QuestionBank;
};

/** The questions about one official code, and the test they'd go into for one of their classes. */
export async function getItemQuestions({
  age,
  askedFor,
  classSubjectId,
  itemId,
  schoolId,
}: {
  age: number | null;
  /** The class more would be written for, when none of theirs has this topic. */
  askedFor: string | null;
  classSubjectId: string | null;
  itemId: string;
  schoolId: string;
}): Promise<SchoolAnswer<ItemQuestions>> {
  "use cache: private";

  // They come with their answers, so only for whoever may open the library.
  const item = await readLibraryItem({ itemId, schoolId });

  if (item.status !== "ready") {
    return item;
  }

  const [askable, room] = await Promise.all([
    listAskableSkills({ age, itemId }),
    classSubjectId ? askSchool(seeToGive, { classSubjectId }) : null,
  ]);

  const given = room?.status === "ready" ? room.data : null;
  const newest = given?.testDrafts.find(({ isFirst }) => !isFirst);
  const test = newest && (await askSchool(seeTest, { assignmentId: newest.id }));
  const questions = test?.status === "ready" ? (test.data?.questions ?? []) : [];

  const forClass = classSubjectId ?? askedFor;

  const bank = await readQuestionBank({
    about: forClass ? { classSubjectId: forClass } : { schoolId },
    age: askable.age,
    ask: askSchool,
    asked: given?.askedItemIds,
    skillIds: askable.skillIds,
    topicId: itemId,
  });

  const data = {
    addsTo:
      given && classSubjectId
        ? {
            classSubjectId,
            draft: newest
              ? {
                  id: newest.id,
                  itemIds: questions.flatMap((question) => question.itemId ?? []),
                  title: newest.title,
                }
              : null,
          }
        : null,
    bank,
  };

  return { data, status: "ready" };
}

/** More of the same, or those on another of its skills. */
export async function readItemQuestions({
  age,
  askedFor,
  itemId,
  most,
  schoolId,
  skillId,
}: {
  age: number | null;
  /** The class more would be written for. */
  askedFor: string | null;
  itemId: string;
  most?: number;
  schoolId: string;
  skillId?: string;
}): Promise<SchoolAnswer<QuestionBank>> {
  const item = await readLibraryItem({ ask: askSchoolNow, itemId, schoolId });

  if (item.status !== "ready") {
    return item;
  }

  const { age: youngest, skillIds } = await listAskableSkills({ age, itemId });

  return {
    data: await readQuestionBank({
      about: askedFor ? { classSubjectId: askedFor } : { schoolId },
      age: youngest,
      ask: askSchoolNow,
      most,
      skillId,
      skillIds,
      topicId: itemId,
    }),
    status: "ready",
  };
}

export type FoundTopic = Pick<FoundItem, "code" | "credit" | "id" | "title"> & {
  questions: number;
};

/** The official codes a search found, each with how many questions there are for somebody this old. */
export async function countTopics({
  age,
  found,
}: {
  age: number | null;
  found: readonly Omit<FoundTopic, "questions">[];
}): Promise<FoundTopic[]> {
  const behind = await listSkillsBehind(toIdKey(found.map(({ id }) => id)));

  const counted = await countAskable({
    ageOf: () => age,
    items: found.map(({ code, credit, id, title }) => ({
      code,
      credit,
      id,
      skillIds: behind.find(({ itemId }) => itemId === id)?.skillIds ?? [],
      title,
    })),
  });

  return counted.slice(0, MOST_TOPICS).map(({ skillIds: _skills, ...topic }) => topic);
}

/** What a teacher typed while building a test: the official codes it could be, with what each has for its class. */
export async function findTopicsForTest({
  assignmentId,
  typed,
}: {
  assignmentId: string;
  typed: string;
}): Promise<SchoolAnswer<FoundTopic[]>> {
  const answer = await askSchoolNow(seeTest, { assignmentId });

  if (answer.status !== "ready") {
    return answer;
  }

  const { data: test } = answer;
  const room = test && (await askSchoolNow(seeToGive, { classSubjectId: test.classSubjectId }));

  if (!test || room?.status !== "ready" || !room.data) {
    return { reason: "yearClosed", status: "refused" };
  }

  const { place, schoolId } = room.data;
  const found = await findInLibrary({ most: MOST_TOPICS, place, schoolId, typed });

  if (found.status !== "ready") {
    return found;
  }

  return { data: await countTopics({ age: test.youngest, found: found.data }), status: "ready" };
}
