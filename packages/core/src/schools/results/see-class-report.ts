import { uniqueBy } from "@zoonk/utils/unique-by";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getSkillNameRows, toIdKey } from "../../library/_utils/shared-rows";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { type SchoolActor, defineSchoolRead } from "../access/define-school-capability";
import { nameCourses } from "../classes/name-courses";
import { shownNameSchema } from "../day/see-class";
import { readTheirAreas } from "../day/their-subjects";
import {
  type Followed,
  followedSchema,
  listSkillCodes,
  skillCodeSchema,
} from "../library/skill-codes";
import { pictureSkills } from "../library/skill-pictures";
import { localizedSchema } from "../places/place-schema";
import { SKILL_LEVELS } from "../skills/skill-level";
import { assignmentKindSchema } from "../work/assignment-kind";
import { nameLessons } from "../work/name-lessons";
import { type ClassTerm, readClassTerm } from "./read-class-term";
import { type Piece } from "./read-pieces";

const askedSchema = z.strictObject({
  classId: uuidSchema(),
  subjectId: uuidSchema().nullable().describe("One of the class's. Every one of theirs when null"),
  termKey: z.string().nullable().describe("The last one with any work when nobody says"),
});

type TermGiven = Parameters<typeof readClassTerm>[0];

/** A class's term as this person sees it: the subjects that are theirs, and what students know in the ones they may. */
async function readTheirTerm(
  {
    actor: { personId },
    db,
    now,
    school,
    teaches,
  }: Pick<TermGiven, "db" | "now" | "school" | "teaches"> & {
    actor: Pick<SchoolActor, "personId">;
  },
  { area, ...asked }: z.output<typeof askedSchema> & { area: "learning" | "work" },
): Promise<ClassTerm | null> {
  const { classId } = asked;
  const inArea = await readTheirAreas({ classId, db, now, personId, school });

  return readClassTerm({
    ...asked,
    db,
    isTheirs: inArea({ area }),
    now,
    school,
    seesSkillsOf: inArea({ area: "learning" }),
    teaches,
  });
}

const levelCounts = { gettingThere: z.int(), knows: z.int(), needsHand: z.int() };

const reportSchema = z.object({
  className: z.string(),
  languages: z.array(z.string()),
  /** The newest first. */
  pieces: z.array(
    z.object({
      done: z.int(),
      /** Null for the paths some students are on, which are one line together. */
      id: z.string().nullable(),
      kind: assignmentKindSchema,
      lessonId: z.string().nullable(),
      of: z.int(),
      picture: lessonIconSchema,
      title: z.string(),
    }),
  ),
  /** What fewest know first, since that's what to teach again. */
  skills: z.array(
    z.object({
      ...levelCounts,
      codes: z.array(skillCodeSchema),
      followed: z.array(followedSchema),
      name: z.string(),
      skillId: z.string(),
    }),
  ),
  /** How many were in the class at the term's end, or are now. */
  students: z.int(),
  subjectId: z.string().nullable(),
  subjects: z.array(z.object({ id: z.string(), key: z.string(), name: localizedSchema })),
  termKey: z.string(),
  terms: z.array(z.object({ key: z.string(), name: localizedSchema })),
  /** How many of them did any of it. */
  took: z.int(),
});

export type ClassReport = z.output<typeof reportSchema>;

/** What's on students' own paths is one line: of everybody who has one, how many did something on it. */
function toLines(pieces: readonly Piece[]): ClassReport["pieces"] {
  const onPaths = pieces.filter(({ pathId }) => pathId !== null);
  const [path] = onPaths;
  const count = (key: "doneIds" | "forIds") => new Set(onPaths.flatMap((one) => one[key])).size;

  return [
    ...(path
      ? [
          {
            done: count("doneIds"),
            id: null,
            kind: path.kind,
            lessonId: null,
            of: count("forIds"),
            picture: null,
            title: "",
          },
        ]
      : []),
    ...pieces
      .filter(({ pathId }) => pathId === null)
      .map(({ doneIds, forIds, hands, id, kind, lessonId, title }) => ({
        done: Math.max(doneIds.length, Math.min(hands, forIds.length)),
        id,
        kind,
        lessonId,
        of: forIds.length,
        picture: null,
        title,
      })),
  ];
}

/** How many stand at each level of a skill, for every one somebody has a level on. */
export function countLevels({ skills, standings, students, subjects }: ClassTerm) {
  const bySkill = Map.groupBy(standings, ({ skillId }) => skillId);
  const gradeOf = new Map(students.map(({ gradeKey, personId }) => [personId, gradeKey]));

  return skills
    .map(({ classSubjectId, skillId }) => {
      const own = bySkill.get(skillId) ?? [];

      const at = (level: (typeof SKILL_LEVELS)[number]) =>
        own.filter((one) => one.level === level).length;

      const grades = new Set(own.map(({ personId }) => gradeOf.get(personId)));
      const followed = subjects.find(({ id }) => id === classSubjectId)?.followed ?? [];

      return {
        followed: [...followed].flatMap(([gradeKey, one]) => (grades.has(gradeKey) ? [one] : [])),
        gettingThere: at("gettingThere"),
        knows: at("knows"),
        needsHand: at("needsHand"),
        skillId,
        subjectId: classSubjectId,
      };
    })
    .filter(({ gettingThere, knows, needsHand }) => gettingThere + knows + needsHand > 0);
}

const shareKnown = ({
  gettingThere,
  knows,
  needsHand,
}: Pick<ClassReport["skills"][number], "gettingThere" | "knows" | "needsHand">) =>
  knows / (gettingThere + knows + needsHand);

/**
 * Each skill with its name and its official codes, which are everyone's: of each grade it's shown for, since the same
 * skill has another code a year later. One that lost its name goes.
 */
export async function nameSkills<Skill extends { followed: readonly Followed[]; skillId: string }>(
  skills: readonly Skill[],
): Promise<(Skill & Pick<ClassReport["skills"][number], "codes" | "name">)[]> {
  const asked = skills.flatMap(({ followed, skillId }) =>
    followed.map((one) => ({ key: JSON.stringify(one), one, skillId })),
  );

  const lists = [...Map.groupBy(asked, ({ key }) => key)];

  const [rows, ...codes] = await Promise.all([
    getSkillNameRows(toIdKey(skills.map(({ skillId }) => skillId))),
    ...lists.map(([, own]) =>
      listSkillCodes({
        followed: own[0]?.one ?? null,
        skillIds: toIdKey(own.map(({ skillId }) => skillId)),
      }),
    ),
  ]);

  const names = new Map(rows.map(({ id, name }) => [id, name]));
  const codesOf = new Map(lists.map(([key], index) => [key, codes[index]]));

  return skills.flatMap((skill) => {
    const name = names.get(skill.skillId);

    const own = skill.followed.flatMap(
      (one) => codesOf.get(JSON.stringify(one))?.get(skill.skillId) ?? [],
    );

    return name ? [{ ...skill, codes: uniqueBy(own, ({ itemId }) => itemId), name }] : [];
  });
}

/** One term of a class: who took part in what, and how many know what it was asked. It names no student. */
export const seeClassReport = defineSchoolRead({
  area: "work",
  complete: async (seen) => {
    if (!seen) {
      return null;
    }

    const [pieces, skills, subjects] = await Promise.all([
      nameLessons(seen.pieces),
      nameSkills(seen.skills),
      nameCourses(seen.subjects),
    ]);

    return { ...seen, pieces, skills, subjects };
  },
  input: askedSchema,
  name: "seeClassReport",
  output: reportSchema.nullable(),
  run: async (given, { subjectId, ...asked }) => {
    const term = await readTheirTerm(given, { ...asked, area: "work", subjectId });

    return (
      term && {
        className: term.className,
        languages: term.languages,
        pieces: toLines(term.pieces),
        skills: countLevels(term)
          .toSorted((a, b) => shareKnown(a) - shareKnown(b) || a.skillId.localeCompare(b.skillId))
          .map((skill) => ({ ...skill, codes: [], name: "" })),
        students: term.students.length,
        subjectId: term.subjects.some(({ id }) => id === subjectId) ? subjectId : null,
        subjects: term.subjects.map(({ id, key, name }) => ({ id, key, name })),
        termKey: term.term.key,
        terms: term.terms.map(({ key, name }) => ({ key, name })),
        took: new Set(term.pieces.flatMap(({ doneIds }) => doneIds)).size,
      }
    );
  },
  target: ({ classId }) => ({ class: classId }),
});

/** Who stands where on one skill of that report. */
export const seeReportSkill = defineSchoolRead({
  area: "learning",
  complete: async (seen) => {
    if (!seen) {
      return null;
    }

    const [[named], pictures] = await Promise.all([
      nameSkills([seen.skill]),
      pictureSkills([seen.skill.skillId]),
    ]);

    return named
      ? { ...seen, skill: { ...named, picture: pictures.get(named.skillId) ?? null } }
      : null;
  },
  input: askedSchema.extend({ skillId: uuidSchema() }),
  name: "seeReportSkill",
  needsLessons: true,
  output: z
    .object({
      className: z.string(),
      skill: z.object({
        codes: z.array(skillCodeSchema),
        followed: z.array(followedSchema),
        name: z.string(),
        picture: lessonIconSchema,
        skillId: z.string(),
      }),
      students: z.array(
        z.object({
          level: z.enum(SKILL_LEVELS),
          name: shownNameSchema,
          number: z.int().nullable(),
          personId: z.string(),
        }),
      ),
    })
    .nullable(),
  run: async (given, { skillId, ...asked }) => {
    const term = await readTheirTerm(given, { ...asked, area: "learning" });
    const skill = term && countLevels(term).find((one) => one.skillId === skillId);

    if (!term || !skill) {
      return null;
    }

    const levels = new Map(
      term.standings
        .filter((one) => one.skillId === skillId)
        .map((one) => [one.personId, one.level]),
    );

    return {
      className: term.className,
      skill: { codes: [], followed: skill.followed, name: "", picture: null, skillId },
      students: term.students.flatMap(({ name, number, personId: id }) => {
        const level = levels.get(id);
        return level ? [{ level, name, number, personId: id }] : [];
      }),
    };
  },
  target: ({ classId }) => ({ class: classId }),
});
