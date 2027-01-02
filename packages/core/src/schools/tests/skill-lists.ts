import "server-only";
import { getBaseLanguage } from "@zoonk/utils/languages";
import { z } from "zod";
import { getSharedExamById } from "../../exams/papers/shared-exam";
import { toIdKey } from "../../library/_utils/shared-rows";
import { findFollowed } from "../classes/find-followed";
import { listExamAsks, listItemsOfSkills } from "../library/exam-lists";
import { creditSchema } from "../library/library-contract";
import { type YearRules } from "../places/year-schema";
import { type GivenQuestion } from "../work/assignment-content";
import { type ReadTest } from "./hold-test";
import { type QuestionTally } from "./tally-test";

/** A test's results by an official list: the curriculum the class follows, or what an exam asks. */
export const skillListSchema = z
  .object({
    examBlueprintId: z.string().nullable(),
    framework: z.string().nullable(),
    gradeKey: z.string(),
    /** The exam's, or null for the curriculum. */
    name: z.string().nullable(),
    rows: z.array(
      z
        .object({
          code: z.string().nullable(),
          /** What its words owe, when they're the publisher's. */
          credit: creditSchema.nullable(),
          /** Its page in the library. Null for an exam whose notice has no codes. */
          itemId: z.string().nullable(),
          of: z.int(),
          right: z.int(),
          title: z.string(),
        })
        .meta({ id: "SkillListRow" }),
    ),
    subjectKey: z.string(),
  })
  .meta({ id: "SkillList" });
export type SkillList = z.output<typeof skillListSchema>;

type Tally = { of: number; right: number; skillId: string };

/** What the class did by each code of the exam its questions were picked for. Its name comes with the list's. */
function tallyAsks({
  questions,
  tallies,
}: {
  questions: readonly GivenQuestion[];
  tallies: readonly QuestionTally[];
}): SkillList["rows"] {
  const asks = Map.groupBy(
    questions.filter(({ askId, everyoneGetsPoints }) => askId && !everyoneGetsPoints),
    ({ askId }) => askId ?? "",
  );

  return [...asks].map(([itemId, own]) => {
    const ids = new Set(own.map(({ id }) => id));
    const counted = tallies.filter(({ questionId }) => ids.has(questionId));

    return {
      code: null,
      credit: null,
      itemId,
      of: counted.reduce((sum, { of }) => sum + of, 0),
      right: counted.reduce((sum, { right }) => sum + right, 0),
      title: "",
    };
  });
}

/**
 * The lists a class's results could be read by: the exam's the test was made from, first, and the curriculum's. An
 * exam's codes are about less than the topics of the curriculum they come from, so only a question picked for one
 * says anything of it, and any other test is never read by an exam's list.
 */
export function findSkillLists({
  tallies,
  test: { content, isGiven, row, rules },
  yearRules,
}: {
  tallies: readonly QuestionTally[];
  test: ReadTest;
  yearRules: YearRules;
}): SkillList[] {
  if (!isGiven || rules.isFirst) {
    return [];
  }

  const { exam } = rules;
  const { classSubject } = row;
  const { subjectKey } = classSubject;
  const [firstGrade = ""] = classSubject.schoolClass.gradeKeys;
  const gradeKey = exam?.gradeKey ?? firstGrade;
  const curriculum = findFollowed({ gradeKey, rules: yearRules, subject: classSubject });
  const empty = { examBlueprintId: null, framework: null, gradeKey, rows: [], subjectKey };

  const own = exam && {
    ...empty,
    examBlueprintId: exam.examBlueprintId,
    framework: exam.framework,
    name: exam.name,
    rows: tallyAsks({ questions: content.questions, tallies }),
  };

  return [
    ...(own ? [own] : []),
    ...(curriculum ? [{ ...empty, framework: curriculum, name: null }] : []),
  ];
}

type Asked = Pick<SkillList["rows"][number], "code" | "credit" | "title"> & {
  id: string | null;
  skillIds: readonly string[];
};

async function readAsked({
  language,
  list: { examBlueprintId, framework },
  skillIds,
}: {
  language: string;
  list: SkillList;
  skillIds: string[];
}): Promise<Asked[]> {
  if (examBlueprintId) {
    const { skills = [] } = (await getSharedExamById({ examBlueprintId, language })) ?? {};

    // In the words its notice uses. It gives them no codes.
    return [...new Set(skills.flatMap(({ topics }) => topics))].map((title) => ({
      code: null,
      credit: null,
      id: null,
      skillIds: skills.flatMap(({ skillId, topics }) => (topics.includes(title) ? [skillId] : [])),
      title,
    }));
  }

  return framework ? listItemsOfSkills({ framework, skillIds }) : [];
}

/** An exam's codes that questions were picked for, named and in its own order. */
async function nameAsks({
  framework,
  gradeKey,
  rows,
  subjectKey,
}: Omit<SkillList, "framework"> & { framework: string }): Promise<SkillList["rows"]> {
  const asks = await listExamAsks({ framework, gradeKey, subjectKey });

  return asks.flatMap(({ code, credit, id, title }) => {
    const row = rows.find(({ itemId }) => itemId === id);
    return row ? [{ ...row, code, credit, title }] : [];
  });
}

/** Each list with what the class did by it. One that says nothing about these questions is left out. */
export async function fillSkillLists({
  languages: [language = "en"],
  lists,
  skills,
}: {
  /** The class's, first the one it's taught in. */
  languages: readonly string[];
  lists: readonly SkillList[];
  skills: readonly Tally[];
}): Promise<SkillList[]> {
  const skillIds = toIdKey(skills.map(({ skillId }) => skillId));

  const filled = await Promise.all(
    lists.map(async (list) => {
      const { framework, name } = list;

      if (framework && name !== null) {
        return { ...list, rows: await nameAsks({ ...list, framework }) };
      }

      const asked = await readAsked({ language: getBaseLanguage(language), list, skillIds });

      const rows = asked.flatMap(({ code, credit, id, skillIds: own, title }) => {
        const tallies = skills.filter(({ skillId }) => own.includes(skillId));

        return tallies.length > 0
          ? [
              {
                code,
                credit,
                itemId: id,
                of: tallies.reduce((sum, { of }) => sum + of, 0),
                right: tallies.reduce((sum, { right }) => sum + right, 0),
                title,
              },
            ]
          : [];
      });

      return { ...list, rows };
    }),
  );

  return filled.filter(({ rows }) => rows.length > 0);
}
