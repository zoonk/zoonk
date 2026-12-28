import { MS_PER_DAY } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { listClassmates } from "../attendance/expected-students";
import { shownNameSchema } from "../day/see-class";
import { writingStageSchema } from "../places/writing-stages-schema";
import { getWorkFileName } from "../work/hand-in-task";
import { readEarlyClass } from "./early-class";
import { CHECKED_WORK, EARLY_CHECK, listStageChecks } from "./early-writing";

const ROUND_DAYS = 7;

/** A class is checked over a few days, so a child checked since then is done, and another tap corrects it. */
export function getRoundStart(now: Date): Date {
  return new Date(now.getTime() - ROUND_DAYS * MS_PER_DAY);
}

export const stagePhotoSchema = z
  .object({ name: z.string(), workId: uuidSchema() })
  .meta({ id: "WrittenPage" });

const classStagesSchema = z.object({
  className: z.string(),
  classSubjectId: uuidSchema(),
  languages: z.array(z.string()),
  mayCheck: z.boolean(),
  /** To their families, where the school keeps who they are. */
  mayShow: z.boolean(),
  /** First to last. */
  stages: z.array(writingStageSchema),
  /** The children who are learning to write, in the class's own order. */
  students: z.array(
    z.object({
      enrollmentId: uuidSchema(),
      /** Checked in these days, so there's nothing left to do. */
      isDone: z.boolean(),
      /** Further than in the check before. */
      isUp: z.boolean(),
      name: shownNameSchema,
      personId: uuidSchema(),
      /** Of the page of these days. */
      photo: stagePhotoSchema.nullable(),
      /** Their latest. Null until they're checked. */
      stageKey: z.string().nullable(),
      /** The latest check, while their family can't see it. */
      unshownWorkId: uuidSchema().nullable(),
    }),
  ),
});
export type ClassStages = z.output<typeof classStagesSchema>;

/** How each child of a class writes now. Null for a class with nobody learning to. */
export const seeClassStages = defineSchoolRead({
  area: "work",
  input: z.strictObject({ classId: uuidSchema() }),
  name: "seeClassStages",
  needsLessons: true,
  output: classStagesSchema.nullable(),
  run: async ({ actor, db, may, now, school }, { classId }) => {
    const early = await readEarlyClass({ action: "see", actor, classId, db, now, school });

    if (!early) {
      return null;
    }

    const { enrollments, given, key, stages, subject } = early;

    const rounds = await db.query.assignments.findMany({
      orderBy: { createdAt: "asc" },
      where: { ...EARLY_CHECK, classSubjectId: subject.id },
      with: { works: CHECKED_WORK },
    });

    const checks = listStageChecks(rounds).filter(({ row }) => row.key === key);
    const checksOf = Map.groupBy(checks, ({ personId }) => personId);

    const since = getRoundStart(now);
    const open = rounds.filter(({ createdAt }) => createdAt > since).flatMap(({ works }) => works);

    const students = await listClassmates({
      db,
      school,
      where: { classId, id: { in: enrollments.map(({ id }) => id) } },
    });

    return {
      className: given.schoolClass.name,
      classSubjectId: subject.id,
      languages: given.rules.languages,
      mayCheck: given.isYearOpen && may("change", "work"),
      mayShow: given.isYearOpen && may("change", "work") && school.keepsRecords,
      stages,
      students: students.map(({ enrollmentId, name, personId }) => {
        const [last, before] = (checksOf.get(personId) ?? []).toReversed();
        const own = open.findLast((work) => work.personId === personId);
        const [photo] = own?.fileUrls ?? [];

        return {
          enrollmentId,
          isDone: last !== undefined && last.workId === own?.id,
          isUp: last !== undefined && before !== undefined && last.level > before.level,
          name,
          personId,
          photo: own && photo ? { name: getWorkFileName(photo), workId: own.id } : null,
          stageKey: last ? (stages[last.level - 1]?.key ?? null) : null,
          unshownWorkId: last && !last.isShown ? last.workId : null,
        };
      }),
    };
  },
  target: ({ classId }) => ({ class: classId }),
});
