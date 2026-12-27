import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getSkillNameRows, toIdKey } from "../../library/_utils/shared-rows";
import { defineSchoolList } from "../access/define-school-capability";
import { nameCourses } from "../classes/name-courses";
import { localizedSchema } from "../places/place-schema";
import { askedTownSchema, readTown } from "./read-town";
import { isWhole, nameTown, partSchema, toPart, toParts } from "./town-parts";
import { EVERY_DAY } from "./town-source";

const MOST_SKILLS = 40;

const nameSchema = z.object({ key: z.string(), name: localizedSchema });

const squareSchema = partSchema.extend({
  grade: nameSchema,
  languages: z.array(z.string()),
  /** The one it's about. Null for the whole town. */
  school: z.object({ id: z.string(), name: z.string() }).nullable(),
  /** By name and never by number. Empty for one school. */
  schools: z.array(partSchema.extend({ id: z.string(), name: z.string() })),
  /** The least known first, since that's what to teach again. */
  skills: z.array(partSchema.extend({ name: z.string(), share: z.number(), skillId: z.string() })),
  source: z.string(),
  subject: nameSchema,
});

/** One grade in one subject in the whole town, or in one of its schools. Null for one too small to say. */
export const seeTownSquare = defineSchoolList({
  area: "results",
  complete: async (seen) => {
    if (!seen) {
      return null;
    }

    const [[subject = seen.subject], rows] = await Promise.all([
      nameCourses([seen.subject]),
      getSkillNameRows(toIdKey(seen.skills.map(({ skillId }) => skillId))),
    ]);

    const names = new Map(rows.map(({ id, name }) => [id, name]));

    return {
      ...seen,
      skills: seen.skills.flatMap((skill) => {
        const name = names.get(skill.skillId);
        return name ? [{ ...skill, name }] : [];
      }),
      subject,
    };
  },
  from: ({ schoolId }) => ({ town: schoolId }),
  input: askedTownSchema.extend({
    gradeKey: z.string().min(1),
    insideId: uuidSchema().nullable().describe("One of the town's schools"),
    subjectKey: z.string().min(1),
  }),
  name: "seeTownSquare",
  output: squareSchema.nullable(),
  run: async (reading, { gradeKey, insideId, subjectKey, ...asked }) => {
    const square = { gradeKey, subjectKey };
    const read = await readTown(reading, { ...asked, isClose: true, square });

    const { counted, inside, round } = read;

    const {
      grades: [grade],
      languages,
      subjects: [subject],
    } = nameTown(read);

    const whole = counted.filter((row) => isWhole(row));
    const parts = toParts(whole);
    const school = insideId && inside.find(({ id }) => id === insideId);
    const part = school ? parts.get(school.id) : toPart(whole);

    if (!grade || !subject || !part || (insideId && (!school || part.share === null))) {
      return null;
    }

    const bySkill = Map.groupBy(counted, ({ skillId }) => skillId);

    return {
      ...part,
      grade,
      languages,
      school: school ? { id: school.id, name: school.name } : null,
      schools: school
        ? []
        : inside
            .flatMap(({ id, name }) => {
              const own = parts.get(id);
              return own ? [{ ...own, id, name }] : [];
            })
            .toSorted((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })),
      skills: [...bySkill]
        .flatMap(([skillId, rows]) => {
          const own = school ? toParts(rows).get(school.id) : toPart(rows);

          return skillId && own && own.share !== null
            ? [{ ...own, name: "", share: own.share, skillId }]
            : [];
        })
        .toSorted((a, b) => a.share - b.share || a.skillId.localeCompare(b.skillId))
        .slice(0, MOST_SKILLS),
      source: round?.id ?? EVERY_DAY,
      subject,
    };
  },
});
