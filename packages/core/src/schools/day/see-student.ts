import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getSkillNameRows, toIdKey } from "../../library/_utils/shared-rows";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { listSkillPictures } from "../../library/skills/list-skill-pictures";
import { defineSchoolRead } from "../access/define-school-capability";
import { findFollowed } from "../classes/find-followed";
import { nameCourses } from "../classes/name-courses";
import {
  followedSchema,
  listSkillCodes,
  skillCodeSchema,
  toFollowed,
} from "../library/skill-codes";
import { readStudentReach } from "../paths/read-student-reach";
import { readPlaceNow } from "../people/place-now";
import { localizedSchema } from "../places/place-schema";
import { yearRulesSchema } from "../places/year-schema";
import { listToLearn, readSkillLevels } from "../skills/read-skill-levels";
import { placeInSubjects } from "../skills/read-skill-subjects";
import { SKILL_LEVELS } from "../skills/skill-level";
import { shownNameSchema } from "./see-class";
import { nameClassmates } from "./shown-name";

const ofPerson = z.strictObject({ personId: uuidSchema() });

const skillSchema = z
  .object({
    /** What the class's official curriculum calls it. */
    codes: z.array(skillCodeSchema),
    id: z.string(),
    level: z.enum(SKILL_LEVELS),
    name: z.string(),
    /** A lesson's that teaches it. */
    picture: lessonIconSchema,
  })
  .meta({ id: "StudentSkill" });

/** What a student stands on in each subject, of what they were asked about this year. */
export const seeStudentLearning = defineSchoolRead({
  area: "learning",
  complete: async (seen) => {
    const skillIds = toIdKey(seen.subjects.flatMap(({ skills }) => skills.map(({ id }) => id)));

    const [subjects, names, pictures, codes] = await Promise.all([
      nameCourses(seen.subjects),
      getSkillNameRows(skillIds),
      listSkillPictures(skillIds),
      Promise.all(
        seen.subjects.map(({ followed, skills }) =>
          listSkillCodes({ followed, skillIds: skills.map(({ id }) => id) }),
        ),
      ),
    ]);

    const nameOf = new Map(names.map(({ id, name }) => [id, name]));

    return {
      ...seen,
      subjects: subjects.map((subject, place) => ({
        ...subject,
        skills: subject.skills.flatMap(({ id, ...skill }) => {
          const name = nameOf.get(id);

          return name
            ? [
                {
                  ...skill,
                  codes: codes[place]?.get(id) ?? [],
                  id,
                  name,
                  picture: pictures.get(id) ?? null,
                },
              ]
            : [];
        }),
      })),
    };
  },
  input: ofPerson,
  isOnPhone: true,
  name: "seeStudentLearning",
  needsLessons: true,
  output: z.object({
    languages: z.array(z.string()),
    subjects: z.array(
      z.object({
        /** Theirs in the class they're in. Null for one they had only in another. */
        classSubjectId: z.string().nullable(),
        followed: followedSchema,
        key: z.string(),
        /** This person may give them a path in it. */
        mayGive: z.boolean(),
        /** This person may read what they said about its skills (`seeStudentSkill`). */
        mayOpen: z.boolean(),
        name: localizedSchema,
        /** What needs a hand first, then what's getting there, then what they know. */
        skills: z.array(skillSchema),
      }),
    ),
  }),
  run: async ({ actor, db, may, now, school, teaches }, { personId }) => {
    const enrollment = await readPlaceNow(db, { now, personId, school });

    if (!enrollment) {
      return { languages: [], subjects: [] };
    }

    const { classId, gradeKey, schoolClass } = enrollment;
    const rules = yearRulesSchema.parse(schoolClass.year.rules);
    const { languages, subjects } = rules;
    const levels = await readSkillLevels({ db, now, personIds: [personId], school, teaches });

    const placed = await placeInSubjects({
      db,
      standings: levels.filter(({ level }) => level !== null),
      yearId: schoolClass.yearId,
    });

    const inClass = await db.query.classSubjects.findMany({ where: { classId } });
    const reach = await readStudentReach({ actor, classId, db, may, now, personId, school });
    const isOpen = schoolClass.year.state === "open";
    const order = new Map(subjects.map(({ key }, index) => [key, index]));
    const names = new Map(subjects.map(({ key, name }) => [key, name]));

    return {
      languages,
      subjects: [...Map.groupBy(placed, ({ subjectKey }) => subjectKey)]
        .toSorted(([a], [b]) => (order.get(a) ?? 0) - (order.get(b) ?? 0))
        .map(([key, own]) => {
          const subject = inClass.find(({ subjectKey }) => subjectKey === key);

          const known = own
            .filter(({ level }) => level === "knows")
            .toSorted((a, b) => b.answeredAt.getTime() - a.answeredAt.getTime());

          const theirs = reach.subjects.find(({ id }) => id === subject?.id);

          return {
            classSubjectId: subject?.id ?? null,
            followed: subject
              ? toFollowed({
                  curriculum: findFollowed({ gradeKey, rules, subject }),
                  gradeKey,
                  rules,
                })
              : null,
            key,
            mayGive: isOpen && theirs?.mayGive === true,
            mayOpen: theirs !== undefined,
            name: names.get(key) ?? { en: key },
            // Names, codes and pictures come after, since a skill is everyone's.
            skills: [...listToLearn(own), ...known].flatMap(({ level, skillId }) =>
              level ? [{ codes: [], id: skillId, level, name: "", picture: null }] : [],
            ),
          };
        }),
    };
  },
  target: ({ personId }) => ({ person: personId }),
});

/** The adults who take care of a student, and who may pick them up. */
export const seeStudentFamily = defineSchoolRead({
  area: "contacts",
  input: ofPerson,
  isOnPhone: true,
  name: "seeStudentFamily",
  output: z.array(
    z.object({
      /** The adult's own id, which a talk with them has too. */
      adultId: z.string(),
      id: z.string(),
      mayPickUp: z.boolean(),
      name: shownNameSchema,
      relation: z.string(),
    }),
  ),
  run: async ({ db }, { personId }) => {
    const guardians = await db.query.guardians.findMany({
      orderBy: { createdAt: "asc" },
      where: { childId: personId },
      with: { adult: true },
    });

    return guardians.map(({ adult, id, mayPickUp, relation }) => ({
      adultId: adult.id,
      id,
      mayPickUp,
      name: nameClassmates([adult])(adult),
      relation,
    }));
  },
  target: ({ personId }) => ({ person: personId }),
});
