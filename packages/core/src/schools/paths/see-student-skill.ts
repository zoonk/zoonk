import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getSkillNameRows } from "../../library/_utils/shared-rows";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { listSkillPictures } from "../../library/skills/list-skill-pictures";
import { defineSchoolRead } from "../access/define-school-capability";
import { findFollowed } from "../classes/find-followed";
import {
  followedSchema,
  listSkillCodes,
  skillCodeSchema,
  toFollowed,
} from "../library/skill-codes";
import { readPlaceNow } from "../people/place-now";
import { yearRulesSchema } from "../places/year-schema";
import { hasLessons } from "../plans/school-plan";
import { listReadable, readSaid, saidAnswerSchema } from "../skills/read-said";
import { readSkillLevels } from "../skills/read-skill-levels";
import { placeInSubjects } from "../skills/read-skill-subjects";
import { SKILL_LEVELS, findSkillLevel } from "../skills/skill-level";
import { listRunningTries } from "../tests/list-running-tries";
import { toSchoolDay } from "../work/given-rows";
import { nameLessons } from "../work/name-lessons";
import { isRunning, readPaths } from "./read-paths";
import { readStudentReach } from "./read-student-reach";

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
  today: z.iso.date(),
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

    const { maySeeTests, subjects } = await readStudentReach({
      actor,
      classId,
      db,
      may,
      now,
      personId,
      school,
    });

    const running = await listRunningTries({
      db,
      now,
      school,
      teaches,
      where: { works: { personId } },
    });

    const answerIds = await listReadable({
      answerIds: standing.answerIds,
      db,
      maySeeTests,
      running,
      subjectKeys: subjects.map(({ subjectKey }) => subjectKey),
    });

    const answers = await readSaid({ answerIds, db, timeZone: school.timeZone });

    if (answers.length === 0) {
      return null;
    }

    const subject = subjects.find(({ subjectKey }) => subjectKey === placed?.subjectKey);

    const mayGive = subject?.mayGive && year.state === "open" && hasLessons(school.plan);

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
      // What this person reads of it, so the answers and the level never say two things.
      level: findSkillLevel(answers.map(({ isRight }) => isRight)),
      name: "",
      picture: null,
      today: toSchoolDay(now, school.timeZone),
    };
  },
  target: ({ personId }) => ({ person: personId }),
});
