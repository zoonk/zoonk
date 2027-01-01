import "server-only";
import { getSkillNameRows, toIdKey } from "../../library/_utils/shared-rows";
import { workInSchool } from "../access/work-in-school";
import { subjectGradesSchema } from "../classes/class-shape";
import { listItemsOfSkills } from "../library/exam-lists";
import { yearRulesSchema } from "../places/year-schema";

export const SKILL_COLUMNS = ["id", "name", "codes"];

const SKILLS_AT_ONCE = 500;

/** Every official curriculum the school's years and classes ever followed. */
async function listFrameworks(schoolId: string): Promise<string[]> {
  const found = await workInSchool(schoolId, async ({ db }) => {
    const years = await db.query.schoolYears.findMany({ columns: { rules: true } });
    const subjects = await db.query.classSubjects.findMany({ columns: { grades: true } });

    return [
      ...years.flatMap(({ rules }) =>
        (yearRulesSchema.safeParse(rules).data?.curricula ?? []).map(({ framework }) => framework),
      ),
      ...subjects.flatMap(({ grades }) =>
        subjectGradesSchema.parse(grades).flatMap(({ curriculum }) => curriculum ?? []),
      ),
    ];
  });

  return [...new Set(found)];
}

/** What each skill is called, and its codes in what the school follows: a row each, in `SKILL_COLUMNS`. */
export async function nameTakenSkills({
  schoolId,
  skillIds,
}: {
  schoolId: string;
  skillIds: readonly string[];
}): Promise<string[][]> {
  const frameworks = skillIds.length > 0 ? await listFrameworks(schoolId) : [];
  const ids = toIdKey(skillIds);
  const rows: string[][] = [];

  for (let start = 0; start < ids.length; start += SKILLS_AT_ONCE) {
    const some = ids.slice(start, start + SKILLS_AT_ONCE);

    // oxlint-disable-next-line no-await-in-loop -- A few at a time, however many a school met.
    const [names, ...lists] = await Promise.all([
      getSkillNameRows(some),
      ...frameworks.map((framework) => listItemsOfSkills({ framework, skillIds: some })),
    ]);

    const items = lists.flat();

    rows.push(
      ...names.map(({ id, name }) => [
        id,
        name,
        [
          ...new Set(
            items.flatMap(({ code, skillIds: own }) => (code && own.includes(id) ? [code] : [])),
          ),
        ].join("; "),
      ]),
    );
  }

  return rows;
}
