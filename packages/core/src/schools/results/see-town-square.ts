import { getIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getSkillNameRows, toIdKey } from "../../library/_utils/shared-rows";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { listSkillPictures } from "../../library/skills/list-skill-pictures";
import { defineSchoolList } from "../access/define-school-capability";
import { type SchoolReach } from "../access/reach";
import { nameCourses } from "../classes/name-courses";
import {
  findFollowedInPlace,
  followedSchema,
  listSkillCodes,
  skillCodeSchema,
} from "../library/skill-codes";
import { findPlace } from "../places/find-place";
import { localizedSchema } from "../places/place-schema";
import { pointSchema, toWritingPoints } from "./read-points";
import { askedTownSchema, readTown } from "./read-town";
import { type TownSquare } from "./read-town-counts";
import { countWhoTook, isWhole, nameTown, partSchema, toPart, toParts } from "./town-parts";
import { EVERY_DAY } from "./town-source";

const MOST_SKILLS = 40;

const nameSchema = z.object({ key: z.string(), name: localizedSchema });

const squareSchema = partSchema.extend({
  followed: followedSchema,
  grade: nameSchema,
  languages: z.array(z.string()),
  /** By name: the schools a test was for that have this grade and subject, and where nobody took it. */
  notTaken: z.array(z.string()),
  /** How they write, point by point. */
  points: z.array(pointSchema),
  /** The one it's about. Null for the whole town. */
  school: z.object({ id: z.string(), name: z.string() }).nullable(),
  /** By name and never by number. Empty for one school. */
  schools: z.array(
    partSchema.extend({
      id: z.string(),
      /** Nothing was answered there, and it opens on how they write. */
      isWriting: z.boolean(),
      name: z.string(),
    }),
  ),
  /** The least known first, since that's what to teach again. */
  skills: z.array(
    partSchema.extend({
      codes: z.array(skillCodeSchema),
      name: z.string(),
      /** Of a lesson that teaches it. */
      picture: lessonIconSchema,
      share: z.number(),
      skillId: z.string(),
    }),
  ),
  source: z.string(),
  /** How many the number is from. Null with it. */
  students: z.int().nullable(),
  subject: nameSchema,
  /** The test it's from, and the one before it that asked some of the same. Null for every day. */
  test: z.object({ beforeTitle: z.string().nullable(), title: z.string() }).nullable(),
});

const NOTHING = { change: null, share: null };

type Read = Awaited<ReturnType<typeof readTown>>;

const findTitleBefore = ({ round, rounds }: Pick<Read, "round" | "rounds">): string | null =>
  rounds.find(({ id }) => id === round?.beforeId)?.title ?? null;

/** By name, the schools a test was for that have a class of this grade and subject, where nobody took it. */
async function listNotTaken(
  reach: SchoolReach,
  {
    inside,
    round: { forSchoolIds },
    square: { gradeKey, subjectKey },
    whole,
  }: Pick<Read, "inside"> & {
    round: NonNullable<Read["round"]>;
    square: TownSquare;
    whole: Read["counted"];
  },
): Promise<string[]> {
  const took = new Set(whole.map(({ schoolId }) => schoolId));
  const isFor = (id: string) => forSchoolIds.length === 0 || forSchoolIds.includes(id);
  const others = inside.filter(({ id }) => !took.has(id) && isFor(id));

  const classes = await reach.schoolClasses.findMany({
    columns: { schoolId: true },
    where: {
      gradeKeys: { arrayContains: [gradeKey] },
      schoolId: { in: others.map(({ id }) => id) },
      subjects: { subjectKey },
      year: { state: "open" },
    },
  });

  const have = new Set(classes.map(({ schoolId }) => schoolId));

  return others
    .filter(({ id }) => have.has(id))
    .map(({ name }) => name)
    .toSorted((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

/** One grade in one subject in the whole town, or in one of its schools. Null for one too small to say. */
export const seeTownSquare = defineSchoolList({
  area: "results",
  complete: async (seen) => {
    if (!seen) {
      return null;
    }

    const ids = toIdKey(seen.skills.map(({ skillId }) => skillId));

    const [[subject = seen.subject], rows, pictures, codes] = await Promise.all([
      nameCourses([seen.subject]),
      getSkillNameRows(ids),
      listSkillPictures(ids),
      listSkillCodes({ followed: seen.followed, skillIds: ids }),
    ]);

    const names = new Map(rows.map(({ id, name }) => [id, name]));

    return {
      ...seen,
      skills: seen.skills.flatMap((skill) => {
        const { skillId } = skill;
        const name = names.get(skillId);
        const picture = pictures.get(skillId) ?? null;
        return name ? [{ ...skill, codes: codes.get(skillId) ?? [], name, picture }] : [];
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

    const { counted, inside, points: written, round } = read;

    const {
      grades: [grade],
      languages,
      subjects: [subject],
    } = nameTown({ ...read, squares: [...read.counted, ...read.points] });

    const whole = counted.filter((row) => isWhole(row));
    const parts = toParts(whole);
    const school = insideId && inside.find(({ id }) => id === insideId);
    const part = (school ? parts.get(school.id) : toPart(whole)) ?? NOTHING;

    const places = [read.town, ...inside].map(({ place: code, settings }) =>
      findPlace({ changes: settings.place, code }),
    );

    const pointsOf = (id: string | null) => toWritingPoints(written, { places, schoolId: id });
    const points = pointsOf(school ? school.id : null);
    const isEmpty = part.share === null && points.length === 0;

    if (!grade || !subject || (insideId && (!school || isEmpty))) {
      return null;
    }

    const bySkill = Map.groupBy(counted, ({ skillId }) => skillId);

    return {
      ...part,
      followed: findFollowedInPlace({
        day: getIsoDay({ now: reading.now, timeZone: read.town.timeZone }),
        gradeKey,
        rules: findPlace({ changes: read.town.settings.place, code: read.town.place }),
        subjectKey,
      }),
      grade,
      languages,
      notTaken:
        round && !school ? await listNotTaken(reading.reach, { inside, round, square, whole }) : [],
      points,
      school: school ? { id: school.id, name: school.name } : null,
      schools: school
        ? []
        : inside
            .flatMap(({ id, name }) => {
              const own = parts.get(id);
              const isWriting = (own?.share ?? null) === null && pointsOf(id).length > 0;
              return own || isWriting ? [{ ...NOTHING, ...own, id, isWriting, name }] : [];
            })
            .toSorted((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })),
      skills: [...bySkill]
        .flatMap(([skillId, rows]) => {
          const known = school ? toParts(rows).get(school.id) : toPart(rows);

          return skillId && known && known.share !== null
            ? [{ ...known, codes: [], name: "", picture: null, share: known.share, skillId }]
            : [];
        })
        .toSorted((a, b) => a.share - b.share || a.skillId.localeCompare(b.skillId))
        .slice(0, MOST_SKILLS),
      source: round?.id ?? EVERY_DAY,
      students:
        part.share === null
          ? null
          : countWhoTook(whole.filter(({ schoolId }) => !school || schoolId === school.id)),
      subject,
      test: round && { beforeTitle: findTitleBefore(read), title: round.title },
    };
  },
});
