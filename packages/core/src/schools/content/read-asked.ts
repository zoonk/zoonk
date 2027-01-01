import "server-only";
import { eq, tables } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { readSharedLibrary } from "../access/shared-library";
import { type OfficialCourse, getOfficialCourse } from "../courses/followed-course";
import { classMeetsSchema, listMeetings } from "../day/class-meets";
import { toMinutes } from "../day/clock-time";
import { type ClassDays } from "../day/read-class";
import { NOT_ON_A_PATH } from "../paths/path-shape";
import { readPlannedClass } from "../teaching/plan-place";

/** One grade of one class's subject, as somebody who writes for it needs it. Nothing here says whose class it is. */
export type AskedTrack = OfficialCourse & {
  /** How long one class lasts. */
  minutes: number;
  /** When it meets from today on, once for each class. */
  nextDays: string[];
  /** What it planned, was taught, or got a lesson of. */
  startedIds: string[];
};

const USUAL_MINUTES = 50;
/** What a class is written for. A double class, or a timetable somebody got wrong, gets the usual one. */
const WRITTEN_MINUTES = { from: 40, step: 5, until: 60 } as const;
/** Long enough to see when the unit after this one is needed. */
const DAYS_SEEN = 12;

/** Everyone gets what's written for the first class that asks, so its length is one many classes have. */
function getMinutes(meets: unknown): number {
  const [first] = classMeetsSchema.parse(meets);
  const { from, step, until } = WRITTEN_MINUTES;
  const lasts = first ? toMinutes(first.ends) - toMinutes(first.starts) : USUAL_MINUTES;
  return lasts < from || lasts > until ? USUAL_MINUTES : Math.floor(lasts / step) * step;
}

function listNextDays({
  classDays: { calendar, rules },
  meets,
  today,
}: {
  classDays: ClassDays;
  meets: unknown;
  today: string;
}): string[] {
  return calendar
    .values()
    .filter(({ date }) => date >= today)
    .flatMap(({ date }) => listMeetings({ calendar, date, meets, rules }).map(() => date))
    .take(DAYS_SEEN)
    .toArray();
}

/** A lesson given from an item starts it as much as a class planned on it. */
async function listGivenItems(lessonIds: readonly string[]): Promise<string[]> {
  const links = await readSharedLibrary((db) =>
    db.query.curriculumItemLessons.findMany({
      columns: { itemId: true },
      where: { lessonId: { in: [...lessonIds] } },
    }),
  );

  return links.map(({ itemId }) => itemId);
}

/** What one subject of a class follows, grade by grade. Empty once its year closed, or it's for a child nobody writes for. */
async function readTracks({
  classSubjectId,
  db,
  now,
  otherwise,
  school,
}: {
  classSubjectId: string;
  db: SchoolsDb;
  now: Date;
  /** The curriculum a topic is from, for a class that follows none. */
  otherwise?: string;
  school: SchoolFacts;
}) {
  const exists = await db.$count(tables.classSubjects, eq(tables.classSubjects.id, classSubjectId));

  if (exists === 0) {
    return { givenLessonIds: [], tracks: [] };
  }

  const { classDays, gradeKeys, subject } = await readPlannedClass({ classSubjectId, db });
  const { isOpen, rules } = classDays;

  if (!isOpen) {
    return { givenLessonIds: [], tracks: [] };
  }

  const sessions = await db.query.classSessions.findMany({
    columns: { gradeKey: true, itemIds: true, state: true, taughtItemIds: true },
    where: { classSubjectId },
  });

  const given = await db.query.assignments.findMany({
    columns: { lessonId: true },
    // What one student is given to catch up on says nothing of where the class is.
    where: { ...NOT_ON_A_PATH, classSubjectId, lessonId: { isNotNull: true } },
  });

  const today = toIsoDay(getSchoolDay({ now, timeZone: school.timeZone }));

  const tracks = gradeKeys.flatMap((gradeKey): AskedTrack[] => {
    const official = getOfficialCourse({ gradeKey, otherwise, rules, subject });

    return official
      ? [
          {
            ...official,
            minutes: getMinutes(subject.meets),
            nextDays: listNextDays({ classDays, meets: subject.meets, today }),
            startedIds: sessions
              .filter((one) => one.gradeKey === null || one.gradeKey === gradeKey)
              .flatMap(({ itemIds, state, taughtItemIds }) =>
                state === "skipped" ? taughtItemIds : [...itemIds, ...taughtItemIds],
              ),
          },
        ]
      : [];
  });

  return { givenLessonIds: given.flatMap(({ lessonId }) => lessonId ?? []), tracks };
}

type InSchool = { db: SchoolsDb; now: Date; school: SchoolFacts };

/** What of an item says which classes it's for. */
type AskedItem = {
  curriculum: string;
  gradeKeys: readonly string[];
  subjectKeys: readonly string[];
};

/** What a class's subject needs, with what it already started. */
export async function readAskedCourse({
  classSubjectId,
  ...inside
}: InSchool & { classSubjectId: string }): Promise<{
  givenLessonIds: string[];
  tracks: AskedTrack[];
}> {
  return readTracks({ classSubjectId, ...inside });
}

/**
 * What a class needs an item for. One of another grade is written for the age its students have, and stays in its own
 * grade's course.
 */
function pickItemTracks(
  { gradeKeys, subjectKeys }: AskedItem,
  tracks: readonly AskedTrack[],
): AskedTrack[] {
  const inGrade = tracks.filter(({ gradeKey }) => gradeKeys.includes(gradeKey));
  const gradeKey = gradeKeys.at(-1);

  return inGrade.length > 0 || gradeKey === undefined
    ? inGrade
    : tracks
        .filter(({ subjectKey }) => subjectKeys.includes(subjectKey))
        .map((track) => ({ ...track, gradeKey }));
}

/** Every class planned on an item nobody had written, the soonest first. */
export async function readAskedItem({
  item,
  itemId,
  ...inside
}: InSchool & { item: AskedItem; itemId: string }): Promise<
  { neededOn: string; track: AskedTrack }[]
> {
  const { db } = inside;

  const planned = await db.query.classSessions.findMany({
    columns: { classSubjectId: true, day: true, gradeKey: true },
    orderBy: { day: "asc" },
    where: { itemIds: { arrayContains: [itemId] }, planId: { isNull: true }, state: "planned" },
  });

  const asked: { neededOn: string; track: AskedTrack }[] = [];

  // One transaction has one connection, so these take turns.
  for (const { classSubjectId, day, gradeKey } of planned) {
    // oxlint-disable-next-line no-await-in-loop -- See above.
    const { tracks } = await readTracks({ classSubjectId, otherwise: item.curriculum, ...inside });

    asked.push(
      ...pickItemTracks(
        item,
        tracks.filter((track) => gradeKey === null || track.gradeKey === gradeKey),
      ).map((track) => ({ neededOn: toIsoDay(day), track })),
    );
  }

  return asked;
}

/** What each track started counts the lessons it was given too. */
export async function addGiven({
  givenLessonIds,
  tracks,
}: {
  givenLessonIds: readonly string[];
  tracks: readonly AskedTrack[];
}): Promise<AskedTrack[]> {
  const given = givenLessonIds.length > 0 ? await listGivenItems(givenLessonIds) : [];
  return tracks.map((track) => ({ ...track, startedIds: [...track.startedIds, ...given] }));
}
