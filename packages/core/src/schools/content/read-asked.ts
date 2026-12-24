import "server-only";
import { type ContentStage } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { readSharedLibrary } from "../access/shared-library";
import { subjectGradesSchema } from "../classes/class-shape";
import { classMeetsSchema, listMeetings } from "../day/class-meets";
import { toDay } from "../day/day-date";
import { type ClassDays } from "../day/read-class";
import { findCurriculum } from "../places/curricula-for";
import { readPlannedClass } from "../teaching/plan-place";
import { getTeachingLanguage } from "../teaching/teaching-days";
import { pickStage } from "../work/old-enough";

/** One grade of one class's subject, as somebody who writes for it needs it. Nothing here says whose class it is. */
export type AskedTrack = {
  /** The publisher's id of the curriculum it follows. */
  curriculum: string;
  gradeKey: string;
  language: string;
  /** How long one class lasts. */
  minutes: number;
  /** When it meets from today on, once for each class. */
  nextDays: string[];
  stage: ContentStage | null;
  /** What it planned, was taught, or got a lesson of. */
  startedIds: string[];
  subjectKey: string;
  wantsCourse: boolean;
};

const USUAL_MINUTES = 50;
/** What a class is written for. A double class, or a timetable somebody got wrong, gets the usual one. */
const WRITTEN_MINUTES = { from: 40, step: 5, until: 60 } as const;
const HOUR = 60;
/** Long enough to see when the unit after this one is needed. */
const DAYS_SEEN = 12;

function toMinutes(time: string): number {
  const [hours = "0", minutes = "0"] = time.split(":");
  return Number(hours) * HOUR + Number(minutes);
}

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
    db.curriculumItemLesson.findMany({
      select: { itemId: true },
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
  school,
}: {
  classSubjectId: string;
  db: SchoolsDb;
  now: Date;
  school: SchoolFacts;
}) {
  const exists = await db.classSubject.count({ where: { id: classSubjectId } });

  if (exists === 0) {
    return { givenLessonIds: [], tracks: [] };
  }

  const { classDays, gradeKeys, subject } = await readPlannedClass({ classSubjectId, db });
  const { isOpen, rules } = classDays;

  if (!isOpen) {
    return { givenLessonIds: [], tracks: [] };
  }

  const sessions = await db.classSession.findMany({
    select: { gradeKey: true, itemIds: true, state: true, taughtItemIds: true },
    where: { classSubjectId },
  });

  const given = await db.assignment.findMany({
    select: { lessonId: true },
    where: { classSubjectId, lessonId: { not: null } },
  });

  const own = subjectGradesSchema.parse(subject.grades);
  const grades = rules.stages.flatMap((stage) => stage.grades);
  const today = toDay(getSchoolDay({ now, timeZone: school.timeZone }));

  const tracks = gradeKeys.flatMap((gradeKey): AskedTrack[] => {
    const choice = own.find(({ grade }) => grade === gradeKey);
    const age = grades.find(({ key }) => key === gradeKey)?.age;
    const stage = age === undefined ? undefined : pickStage(age);

    const curriculum =
      choice?.curriculum ??
      findCurriculum({
        day: rules.starts,
        grade: gradeKey,
        place: rules,
        subject: subject.subjectKey,
      });

    return stage === undefined || !curriculum
      ? []
      : [
          {
            curriculum,
            gradeKey,
            language: getTeachingLanguage(rules.languages),
            minutes: getMinutes(subject.meets),
            nextDays: listNextDays({ classDays, meets: subject.meets, today }),
            stage,
            startedIds: sessions
              .filter((one) => one.gradeKey === null || one.gradeKey === gradeKey)
              .flatMap(({ itemIds, state, taughtItemIds }) =>
                state === "skipped" ? taughtItemIds : [...itemIds, ...taughtItemIds],
              ),
            subjectKey: subject.subjectKey,
            wantsCourse: choice?.wantsCourse === true,
          },
        ];
  });

  return { givenLessonIds: given.flatMap(({ lessonId }) => lessonId ?? []), tracks };
}

type InSchool = { db: SchoolsDb; now: Date; school: SchoolFacts };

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

/** Every class planned on an item nobody had written, the soonest first. */
export async function readAskedItem({
  itemId,
  ...inside
}: InSchool & { itemId: string }): Promise<{ neededOn: string; track: AskedTrack }[]> {
  const { db } = inside;

  const planned = await db.classSession.findMany({
    orderBy: { day: "asc" },
    select: { classSubjectId: true, day: true, gradeKey: true },
    where: { itemIds: { has: itemId }, planId: null, state: "planned" },
  });

  const asked: { neededOn: string; track: AskedTrack }[] = [];

  // One transaction has one connection, so these take turns.
  for (const { classSubjectId, day, gradeKey } of planned) {
    // oxlint-disable-next-line no-await-in-loop -- See above.
    const { tracks } = await readTracks({ classSubjectId, ...inside });

    asked.push(
      ...tracks
        .filter((track) => gradeKey === null || track.gradeKey === gradeKey)
        .map((track) => ({ neededOn: toDay(day), track })),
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
