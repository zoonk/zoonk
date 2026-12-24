import "server-only";
import { getBaseLanguage } from "@zoonk/utils/languages";
import { z } from "zod";
import { getSharedExamById } from "../../exams/papers/shared-exam";
import { toIdKey } from "../../library/_utils/shared-rows";
import { findFollowed } from "../classes/find-followed";
import { listExamAsks, listItemsOfSkills } from "../library/exam-lists";
import { creditSchema } from "../library/library-contract";
import { findPlace } from "../places/find-place";
import { rulesFor } from "../places/rule-for";
import { type YearRules } from "../places/year-schema";
import { type ReadTest } from "./hold-test";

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

/**
 * The lists a class's results could be read by, with nothing in them yet. The one the test was made from goes
 * first. An exam a class sits in a later year is read by that year's list.
 */
export function findSkillLists({
  place,
  test: { isGiven, row, rules },
  yearRules,
}: {
  /** The school's. */
  place: string;
  test: ReadTest;
  yearRules: YearRules;
}): SkillList[] {
  if (!isGiven || rules.isFirst) {
    return [];
  }

  const { exam } = rules;
  const { classSubject } = row;
  const { subjectKey } = classSubject;
  const [gradeKey = ""] = classSubject.schoolClass.gradeKeys;
  const curriculum = findFollowed({ gradeKey, rules: yearRules, subject: classSubject });
  const { exams, stages } = findPlace({ code: place });
  const grades = stages.flatMap((stage) => stage.grades.map(({ key }) => key));
  const ahead = grades.slice(Math.max(0, grades.indexOf(gradeKey)));
  const empty = { examBlueprintId: null, framework: null, gradeKey, rows: [], subjectKey };

  const ofExams = exams.flatMap((one): SkillList[] => {
    if (one.kind !== "listed") {
      return [];
    }

    const papers = one.papers.filter(({ subjects }) => subjects.includes(subjectKey));
    const sitsIn = ahead.find((grade) => rulesFor({ grade, rules: papers, stages }).length > 0);

    return sitsIn ? [{ ...empty, framework: one.framework, gradeKey: sitsIn, name: one.name }] : [];
  });

  const own = exam?.examBlueprintId
    ? [{ ...empty, examBlueprintId: exam.examBlueprintId, name: exam.name }]
    : ofExams.filter(({ framework }) => framework === exam?.framework);

  return [
    ...own,
    ...(curriculum ? [{ ...empty, framework: curriculum, name: null }] : []),
    ...ofExams.filter((list) => !own.includes(list)),
  ];
}

type Asked = Pick<SkillList["rows"][number], "code" | "credit" | "title"> & {
  id: string | null;
  skillIds: readonly string[];
};

async function readAsked({
  language,
  list: { examBlueprintId, framework, gradeKey, name, subjectKey },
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

  if (!framework) {
    return [];
  }

  return name === null
    ? listItemsOfSkills({ framework, skillIds })
    : listExamAsks({ framework, gradeKey, subjectKey });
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
