import "server-only";
import { getSkillNameRows, toIdKey } from "../../library/_utils/shared-rows";
import { askSchool, askSchoolNow } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { findYoungestAsked, keepAskable } from "../library/count-questions";
import { listSkillsBehind } from "../library/exam-lists";
import { type FoundItem, findInLibrary } from "../library/find-in-library";
import { readLibraryItem } from "../library/teaching-tracks";
import { readAnswerPair } from "../work/grade-question";
import { copyBankQuestions } from "../work/practice-questions";
import { seeToGive } from "../work/see-to-give";
import { listCandidates } from "./list-candidates";
import { seeTest } from "./see-test";
import { showAsked } from "./show-asked";
import { QUESTIONS_AT_ONCE } from "./test-rules";
import { type SeenTest } from "./test-schema";

/** Most topics have no question yet, so a search looks further than it shows. */
export const MOST_LOOKED_AT = 48;
const MOST_TOPICS = 8;

type BankQuestion = Pick<SeenTest["questions"][number], "language" | "support" | "text"> & {
  /** What it can be answered with, or the one right answer of a question with nothing to pick. */
  choices: { isRight: boolean; text: string | null }[];
  itemId: string;
};

export type QuestionBank = {
  hasMore: boolean;
  /** On the skill that was picked, with those the class wasn't asked first. */
  questions: BankQuestion[];
  skillId: string | null;
  skills: { id: string; name: string }[];
};

/** Some of the bank's questions on one of these skills, to read with their answers. */
export async function readQuestionBank({
  age,
  asked = [],
  examBlueprintId = null,
  most = QUESTIONS_AT_ONCE,
  skillId: picked,
  skillIds,
  used = [],
}: {
  /** The youngest who'd be asked. Null for nobody in particular. */
  age: number | null;
  /** What the class was asked before, which goes last. */
  asked?: readonly string[];
  examBlueprintId?: string | null;
  most?: number;
  skillId?: string;
  skillIds: readonly string[];
  /** What's in the test already, which stays out. */
  used?: readonly string[];
}): Promise<QuestionBank> {
  const skillId = skillIds.find((id) => id === picked) ?? skillIds[0] ?? null;

  const [names, candidates] = await Promise.all([
    getSkillNameRows(toIdKey(skillIds)),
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
    questions: copied.map(({ question }) => {
      const { choices, ...shown } = showAsked(question);

      const { right } = readAnswerPair({ answer: null, question });

      return {
        choices: choices.length > 0 ? choices : [{ isRight: true, text: right }],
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

/** The skills behind an official code with something to ask these students, or whoever it was written for. */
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

  const askable = await keepAskable({
    ageOf: () => age,
    items: all.map((id) => ({ id, skillIds: [id] })),
  });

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
  classSubjectId,
  itemId,
  schoolId,
}: {
  age: number | null;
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
    bank: await readQuestionBank({
      age: askable.age,
      asked: given?.askedItemIds,
      skillIds: askable.skillIds,
    }),
  };

  return { data, status: "ready" };
}

/** More of the same, or those on another of its skills. */
export async function readItemQuestions({
  age,
  itemId,
  most,
  schoolId,
  skillId,
}: {
  age: number | null;
  itemId: string;
  most?: number;
  schoolId: string;
  skillId?: string;
}): Promise<SchoolAnswer<QuestionBank>> {
  const item = await readLibraryItem({ itemId, schoolId });

  if (item.status !== "ready") {
    return item;
  }

  const { age: youngest, skillIds } = await listAskableSkills({ age, itemId });

  return {
    data: await readQuestionBank({ age: youngest, most, skillId, skillIds }),
    status: "ready",
  };
}

export type FoundTopic = Pick<FoundItem, "code" | "credit" | "id" | "title"> & {
  questions: number;
};

/** Of the official codes a search found, the first with questions for somebody this old. */
export async function pickAskableTopics({
  age,
  found,
}: {
  age: number | null;
  found: readonly Omit<FoundTopic, "questions">[];
}): Promise<FoundTopic[]> {
  const behind = await listSkillsBehind(toIdKey(found.map(({ id }) => id)));

  const askable = await keepAskable({
    ageOf: () => age,
    items: found.map(({ code, credit, id, title }) => ({
      code,
      credit,
      id,
      skillIds: behind.find(({ itemId }) => itemId === id)?.skillIds ?? [],
      title,
    })),
  });

  return askable.slice(0, MOST_TOPICS).map(({ skillIds: _skills, ...topic }) => topic);
}

/** What a teacher typed while building a test: the official codes it could be, those with questions for its class. */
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
  const found = await findInLibrary({ most: MOST_LOOKED_AT, place, schoolId, typed });

  if (found.status !== "ready") {
    return found;
  }

  return {
    data: await pickAskableTopics({ age: test.youngest, found: found.data }),
    status: "ready",
  };
}
