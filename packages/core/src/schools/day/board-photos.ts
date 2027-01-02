import "server-only";
import { eq, foundRow, tables } from "@zoonk/db";
import { parseIsoDay, toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import {
  type SchoolActor,
  defineSchoolChange,
  defineSchoolRead,
  refuse,
} from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { takesBoardPhotos } from "../access/lets-in";
import { getRoleAccess } from "../access/roles";
import { getSchoolDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { type FoundTarget } from "../access/targets";
import { areRecordsHeld } from "../data/hold-records";
import { deleteSchoolFiles, getSchoolFolder } from "../data/school-files";
import { liveRole } from "../roles/role-rules";
import { holdSession, lockSession, placeSchema } from "../teaching/plan-place";
import { claimedFileSchema, getWorkFileName } from "../work/hand-in-task";
import { MOST_FILES } from "../work/work-file-names";

const inSession = z.strictObject({ sessionId: uuidSchema() });
const oneOf = inSession.extend({ name: z.string() });

/** By name, each opened with its session's id. */
const photosSchema = z.object({ photos: z.array(z.string()), sessionId: z.string() });
export type BoardPhotos = z.output<typeof photosSchema>;

/** With the class it's of, since nobody may have said how that went. */
const boardSchema = photosSchema.extend({ day: z.iso.date(), subjectKey: z.string() });
export type ClassBoard = z.output<typeof boardSchema>;

type Asking = {
  actor: SchoolActor;
  classId: string | null;
  db: SchoolsDb;
  now: Date;
  school: SchoolFacts;
};

/**
 * Whose board it is: the class's own students, and whoever teaches it. With `isForLeaders`, whoever may change every
 * class of the school too: they answer for its records, so a family's request to take a photo out is met.
 */
async function readOwnBoards({
  actor: { audience, personId },
  classId,
  db,
  isForLeaders,
  now,
  school,
}: Asking & { isForLeaders: boolean }): Promise<(classSubjectId: string | null) => boolean> {
  if (audience === "student") {
    return () => true;
  }

  const held = await db.query.schoolRoles.findMany({
    where: {
      AND: [
        liveRole(now),
        {
          OR: [
            { reach: "school" },
            { classId: classId ?? "" },
            { classSubject: { classId: classId ?? "" } },
          ],
        },
      ],
      personId,
    },
  });

  const { roles } = school.settings;

  const own = held.filter(({ reach, role }) => {
    const { teaching } = getRoleAccess({ role, roles });
    return reach === "school" ? isForLeaders && teaching === "change" : teaching !== undefined;
  });

  return (classSubjectId) =>
    own.some((role) => role.classSubjectId === null || role.classSubjectId === classSubjectId);
}

/** Whether one day's board is theirs, to see its photos and take one out. */
async function isOwnBoard({
  target: { classId, classSubjectId },
  ...asking
}: Omit<Asking, "classId"> & { target: Pick<FoundTarget, "classId" | "classSubjectId"> }) {
  const isOwn = await readOwnBoards({ ...asking, classId, isForLeaders: true });
  return isOwn(classSubjectId);
}

/**
 * One more photo of what was on the board. `storeBoardPhoto` asks for it, and stores the photo where this says. The
 * device names each, so one sent twice is one. Where no student gets in nobody would see it, so none is kept, and a
 * teacher alone keeps none either: a child may be in it, and no school answers for that.
 */
export const addBoardPhoto = defineSchoolChange({
  alsoChanges: ["learning"],
  area: "teaching",
  input: placeSchema.extend({ classSubjectId: uuidSchema(), photoId: uuidSchema() }),
  name: "addBoardPhoto",
  output: photosSchema.extend({ claimed: claimedFileSchema }),
  run: async (
    { actor, db, now, school, target: { classId } },
    { classSubjectId, photoId, ...place },
  ) => {
    const isOwn = await readOwnBoards({ actor, classId, db, isForLeaders: false, now, school });

    if (!takesBoardPhotos(school) || !isOwn(classSubjectId)) {
      return refuse("notTheirs");
    }

    if (parseIsoDay(place.day) > getSchoolDay({ now, timeZone: school.timeZone })) {
      return refuse("notYet");
    }

    const { id, photoUrls } = await holdSession({ classSubjectId, db, gradeKey: null, place });
    const pathname = `${getSchoolFolder(school.id)}board/${id}/${photoId}.webp`;
    const next = [...new Set([...photoUrls, pathname])];

    if (next.length > MOST_FILES) {
      return refuse("tooManyFiles");
    }

    await db
      .update(tables.classSessions)
      .set({ photoUrls: next })
      .where(eq(tables.classSessions.id, id));

    return {
      after: { photos: next.length },
      before: { photos: photoUrls.length },
      output: {
        claimed: { pathname, schoolId: school.id },
        photos: next.map((url) => getWorkFileName(url)),
        sessionId: id,
      },
    };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});

/** Takes one out, such as one that caught a child's face. The photo goes before the row that names it, and not while the
 * records of anybody in the class are held. */
export const removeBoardPhoto = defineSchoolChange({
  alsoChanges: ["learning"],
  area: "teaching",
  inClosedYear: true,
  input: oneOf,
  name: "removeBoardPhoto",
  output: photosSchema,
  run: async ({ actor, db, now, school, target }, { name, sessionId }) => {
    if (!(await isOwnBoard({ actor, db, now, school, target }))) {
      return refuse("notTheirs");
    }

    const shown = { classId: target.classId ?? "" };

    if (await areRecordsHeld(db, { now, schoolId: school.id, shown })) {
      return refuse("held");
    }

    const { photoUrls } = await lockSession(db, sessionId);
    const next = photoUrls.filter((pathname) => getWorkFileName(pathname) !== name);

    await deleteSchoolFiles({
      paths: photoUrls.filter((pathname) => !next.includes(pathname)),
      schoolId: school.id,
    });

    await db
      .update(tables.classSessions)
      .set({ photoUrls: next })
      .where(eq(tables.classSessions.id, sessionId));

    return {
      after: { photos: next.length },
      before: { photos: photoUrls.length },
      output: { photos: next.map((url) => getWorkFileName(url)), sessionId },
    };
  },
  target: ({ sessionId }) => ({ session: sessionId }),
});

/** Where one is kept, for whoever was in the class that day, its teachers and whoever leads the school. */
export const seeBoardPhoto = defineSchoolRead({
  area: "teaching",
  audiences: ["staff", "student"],
  input: oneOf,
  name: "seeBoardPhoto",
  output: z.object({ pathname: z.string().nullable() }),
  run: async ({ actor, db, now, school, target }, { name, sessionId }) => {
    const isOwn = await isOwnBoard({ actor, db, now, school, target });

    const { photoUrls, state } = foundRow(
      await db.query.classSessions.findFirst({
        columns: { photoUrls: true, state: true },
        where: { id: sessionId },
      }),
    );

    // Until its teacher says how the class went, a photo is only theirs.
    const isOut = actor.audience === "staff" || state === "taught";

    return {
      pathname:
        isOut && isOwn
          ? (photoUrls.find((pathname) => getWorkFileName(pathname) === name) ?? null)
          : null,
    };
  },
  target: ({ sessionId }) => ({ session: sessionId }),
});

/** The photos of every day of a class, for whoever teaches it or leads the school to look at and take out. */
export const seeBoardPhotos = defineSchoolRead({
  area: "teaching",
  input: z.strictObject({ classId: uuidSchema() }),
  name: "seeBoardPhotos",
  output: z.object({ boards: z.array(boardSchema) }),
  run: async ({ actor, db, now, school }, { classId }) => {
    const isOwn = await readOwnBoards({ actor, classId, db, isForLeaders: true, now, school });

    const sessions = await db.query.classSessions.findMany({
      columns: { classSubjectId: true, day: true, id: true, photoUrls: true },
      where: { classSubject: { classId }, photoUrls: { ne: [] } },
      with: { classSubject: { columns: { subjectKey: true } } },
    });

    return {
      boards: sessions
        .filter(({ classSubjectId }) => isOwn(classSubjectId))
        .map(({ classSubject, day, id, photoUrls }) => ({
          day: toIsoDay(day),
          photos: photoUrls.map((url) => getWorkFileName(url)),
          sessionId: id,
          subjectKey: classSubject.subjectKey,
        })),
    };
  },
  target: ({ classId }) => ({ class: classId }),
});
