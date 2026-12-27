import { type Filter } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { readTheirSubjects } from "../day/their-subjects";
import { readPlaceNow } from "../people/place-now";
import { localizedSchema } from "../places/place-schema";
import { writingStageSchema } from "../places/writing-stages-schema";
import { toSchoolDay } from "../work/given-rows";
import { CHECKED_WORK, EARLY_CHECK, type StageCheck, listStageChecks } from "./early-writing";
import { stagePhotoSchema } from "./see-class-stages";

const MOST_CHECKS = 24;
const ofChild = z.strictObject({ personId: uuidSchema() });

/** One child's checks in every class they were in, the first one first. */
async function readChecks(
  db: SchoolsDb,
  {
    onlyShown = false,
    personId,
    subjectKeys,
  }: { onlyShown?: boolean; personId: string; subjectKeys?: string[] },
) {
  const where: Filter<"works"> = {
    personId,
    ...(onlyShown && { sentAt: { isNotNull: true as const } }),
  };

  const rounds = await db.query.assignments.findMany({
    limit: MOST_CHECKS,
    orderBy: { createdAt: "desc" },
    where: {
      ...EARLY_CHECK,
      ...(subjectKeys && { classSubject: { subjectKey: { in: subjectKeys } } }),
      works: where,
    },
    with: { classSubject: true, works: { ...CHECKED_WORK, where } },
  });

  return { checks: listStageChecks(rounds), rounds };
}

/** The subjects of a child's class this person teaches. What an earlier class was checked in goes by the same names. */
async function listTheirSubjects({
  personId,
  staffId,
  ...asked
}: {
  db: SchoolsDb;
  now: Date;
  /** The child. */
  personId: string;
  school: SchoolFacts;
  staffId: string;
}): Promise<string[]> {
  const place = await readPlaceNow(asked.db, { ...asked, personId });

  if (!place) {
    return [];
  }

  const { classId } = place;
  const isTheirs = await readTheirSubjects({ ...asked, area: "work", classId, personId: staffId });
  const subjects = await asked.db.query.classSubjects.findMany({ where: { classId } });
  return subjects.flatMap(({ id, subjectKey }) => (isTheirs(id) ? [subjectKey] : []));
}

const toPhoto = ({ photo, workId }: StageCheck) => (photo ? { name: photo, workId } : null);

const roadSchema = z.object({
  checks: z.array(
    z.object({
      day: z.iso.date(),
      /** Their family can see it. */
      isShown: z.boolean(),
      photo: stagePhotoSchema.nullable(),
      stageKey: z.string(),
      workId: uuidSchema(),
    }),
  ),
  classSubjectId: uuidSchema(),
  mayShow: z.boolean(),
  /** First to last. */
  stages: z.array(writingStageSchema),
  today: z.iso.date(),
});
export type WritingRoad = z.output<typeof roadSchema>;

/** How one child came to write, check by check, for whoever teaches it. Null before the first one. */
export const seeWritingRoad = defineSchoolRead({
  area: "work",
  input: ofChild,
  isOnPhone: true,
  name: "seeWritingRoad",
  needsLessons: true,
  output: roadSchema.nullable(),
  run: async ({ actor, db, may, now, school }, { personId }) => {
    const subjectKeys = await listTheirSubjects({
      db,
      now,
      personId,
      school,
      staffId: actor.personId,
    });

    const { checks, rounds } = await readChecks(db, { personId, subjectKeys });
    const last = checks.at(-1);
    const round = rounds.find(({ works }) => works.some(({ id }) => id === last?.workId));

    if (!last || !round) {
      return null;
    }

    const { key, stages } = last.row;

    return {
      // Where the stages changed since, what came before is on another road.
      checks: checks
        .filter(({ row }) => row.key === key)
        .map((check) => ({
          day: toSchoolDay(check.at, school.timeZone),
          isShown: check.isShown,
          photo: toPhoto(check),
          stageKey: stages[check.level - 1]?.key ?? "",
          workId: check.workId,
        })),
      classSubjectId: round.classSubjectId,
      mayShow: may("change", "work") && school.keepsRecords,
      stages,
      today: toSchoolDay(now, school.timeZone),
    };
  },
  target: ({ personId }) => ({ person: personId }),
});

const shownSchema = z.object({
  /** What they do now, in plain words. Never a stage's name, which one it is or what comes next. */
  about: localizedSchema,
  day: z.iso.date(),
  photo: stagePhotoSchema.nullable(),
});

/** The last page of a child's writing their teacher showed the family. Theirs to keep, whatever the school's plan. */
export const seeShownWriting = defineSchoolRead({
  area: "learning",
  audiences: ["family"],
  input: ofChild,
  isOnPhone: true,
  name: "seeShownWriting",
  output: shownSchema.nullable(),
  run: async ({ db, school }, { personId }) => {
    const { checks } = await readChecks(db, { onlyShown: true, personId });
    const last = checks.at(-1);
    const about = last?.row.stages[last.level - 1]?.about;

    return last && about
      ? { about, day: toSchoolDay(last.at, school.timeZone), photo: toPhoto(last) }
      : null;
  },
  target: ({ personId }) => ({ person: personId }),
});
