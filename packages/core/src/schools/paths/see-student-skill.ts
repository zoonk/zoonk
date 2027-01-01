import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getSkillNameRows } from "../../library/_utils/shared-rows";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { listSkillPictures } from "../../library/skills/list-skill-pictures";
import { defineSchoolRead } from "../access/define-school-capability";
import { findFollowed } from "../classes/find-followed";
import { readTheirSubjects } from "../day/their-subjects";
import {
  followedSchema,
  listSkillCodes,
  skillCodeSchema,
  toFollowed,
} from "../library/skill-codes";
import { readPlaceNow } from "../people/place-now";
import { yearRulesSchema } from "../places/year-schema";
import { hasLessons } from "../plans/school-plan";
import { readSaid, saidAnswerSchema } from "../skills/read-said";
import { readSkillLevels } from "../skills/read-skill-levels";
import { placeInSubjects } from "../skills/read-skill-subjects";
import { SKILL_LEVELS } from "../skills/skill-level";
import { nameLessons } from "../work/name-lessons";
import { isRunning, readPaths } from "./read-paths";

const studentSkillSchema = z.object({
  /** What their level comes from, the newest first. */
  answers: z.array(saidAnswerSchema),
  codes: z.array(skillCodeSchema),
  followed: followedSchema,
  /** Where somebody may put it on a path for them. Null for whoever may not. */
  give: z
    .object({
      classId: z.string(),
      classSubjectId: z.string(),
      /** What the path they're on in that subject is for. Null with none open. */
      openGoalId: z.string().nullable(),
    })
    .nullable(),
  level: z.enum(SKILL_LEVELS).nullable(),
  name: z.string(),
  picture: lessonIconSchema,
});

/** One skill of one student: what they said the last times they were asked about it. */
export const seeStudentSkill = defineSchoolRead({
  area: "learning",
  complete: async (seen, { skillId }) => {
    if (!seen) {
      return null;
    }

    const [[skill], pictures, codes, answers] = await Promise.all([
      getSkillNameRows([skillId]),
      listSkillPictures([skillId]),
      listSkillCodes({ followed: seen.followed, skillIds: [skillId] }),
      nameLessons(seen.answers.map((one) => ({ ...one, picture: null }))),
    ]);

    return {
      ...seen,
      answers,
      codes: codes.get(skillId) ?? [],
      name: skill?.name ?? "",
      picture: pictures.get(skillId) ?? null,
    };
  },
  input: z.strictObject({ personId: uuidSchema(), skillId: uuidSchema() }),
  isOnPhone: true,
  name: "seeStudentSkill",
  needsLessons: true,
  output: studentSkillSchema.nullable(),
  run: async ({ actor, db, may, now, school, teaches }, { personId, skillId }) => {
    const place = await readPlaceNow(db, { now, personId, school });

    const [standing] = await readSkillLevels({
      db,
      now,
      personIds: [personId],
      school,
      skillIds: [skillId],
      teaches,
    });

    if (!place || !standing) {
      return null;
    }

    const { classId, gradeKey, schoolClass } = place;
    const { year } = schoolClass;
    const rules = yearRulesSchema.parse(year.rules);
    const [placed] = await placeInSubjects({ db, standings: [standing], yearId: year.id });

    const subject = placed
      ? await db.query.classSubjects.findFirst({
          where: { classId, subjectKey: placed.subjectKey },
        })
      : undefined;

    const isGiven = await readTheirSubjects({
      action: "change",
      area: "work",
      classId,
      db,
      now,
      personId: actor.personId,
      school,
    });

    const mayGive =
      subject &&
      may("change", "work") &&
      year.state === "open" &&
      hasLessons(school.plan) &&
      isGiven(subject.id);

    const paths = mayGive ? await readPaths({ classId, db, enrollmentIds: [place.id] }) : [];

    return {
      answers: await readSaid({ answerIds: standing.answerIds, db, timeZone: school.timeZone }),
      codes: [],
      followed: subject
        ? toFollowed({ curriculum: findFollowed({ gradeKey, rules, subject }), gradeKey, rules })
        : null,
      give: mayGive
        ? {
            classId,
            classSubjectId: subject.id,
            openGoalId:
              paths.find((path) => path.classSubjectId === subject.id && isRunning(path))
                ?.goalSkillId ?? null,
          }
        : null,
      level: standing.level,
      name: "",
      picture: null,
    };
  },
  target: ({ personId }) => ({ person: personId }),
});
