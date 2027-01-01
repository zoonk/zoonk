import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getSkillNameRows, toIdKey } from "../../library/_utils/shared-rows";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { listSkillPictures } from "../../library/skills/list-skill-pictures";
import { defineSchoolRead } from "../access/define-school-capability";
import { nameCourses } from "../classes/name-courses";
import { shownNameSchema } from "../day/see-class";
import { readTheirAreas } from "../day/their-subjects";
import { followedSchema, listSkillCodes, skillCodeSchema } from "../library/skill-codes";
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
      followed: followedSchema,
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
export function countLevels({ skills, standings, subjects }: ClassTerm) {
  const bySkill = Map.groupBy(standings, ({ skillId }) => skillId);

  return skills
    .map(({ classSubjectId, skillId }) => {
      const own = bySkill.get(skillId) ?? [];

      const at = (level: (typeof SKILL_LEVELS)[number]) =>
        own.filter((one) => one.level === level).length;

      return {
        followed: subjects.find(({ id }) => id === classSubjectId)?.followed ?? null,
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

/** Each skill with its name and its official codes, which are everyone's. One that lost its name goes. */
export async function nameSkills<
  Skill extends { followed: z.output<typeof followedSchema>; skillId: string },
>(
  skills: readonly Skill[],
): Promise<(Skill & Pick<ClassReport["skills"][number], "codes" | "name">)[]> {
  const lists = Map.groupBy(skills, ({ followed }) => JSON.stringify(followed));

  const [rows, ...codes] = await Promise.all([
    getSkillNameRows(toIdKey(skills.map(({ skillId }) => skillId))),
    ...[...lists.values()].map((own) =>
      listSkillCodes({
        followed: own[0]?.followed ?? null,
        skillIds: toIdKey(own.map(({ skillId }) => skillId)),
      }),
    ),
  ]);

  const names = new Map(rows.map(({ id, name }) => [id, name]));
  const codesOf = new Map([...lists.keys()].map((key, index) => [key, codes[index]]));

  return skills.flatMap((skill) => {
    const name = names.get(skill.skillId);
    const own = codesOf.get(JSON.stringify(skill.followed))?.get(skill.skillId) ?? [];
    return name ? [{ ...skill, codes: own, name }] : [];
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
  run: async ({ actor, db, now, school, teaches }, { classId, subjectId, termKey }) => {
    const { personId } = actor;
    const inArea = await readTheirAreas({ classId, db, now, personId, school });

    const term = await readClassTerm({
      classId,
      db,
      isTheirs: inArea({ area: "work" }),
      now,
      school,
      seesSkillsOf: inArea({ area: "learning" }),
      subjectId,
      teaches,
      termKey,
    });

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
      listSkillPictures([seen.skill.skillId]),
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
        followed: followedSchema,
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
  run: async ({ actor, db, now, school, teaches }, { classId, skillId, subjectId, termKey }) => {
    const { personId } = actor;
    const inArea = await readTheirAreas({ classId, db, now, personId, school });

    const term = await readClassTerm({
      classId,
      db,
      isTheirs: inArea({ area: "learning" }),
      now,
      school,
      seesSkillsOf: inArea({ area: "learning" }),
      subjectId,
      teaches,
      termKey,
    });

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
