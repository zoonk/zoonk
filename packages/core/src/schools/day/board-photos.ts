import "server-only";
import { eq, foundRow, tables } from "@zoonk/db";
import { parseIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import {
  type SchoolActor,
  defineSchoolChange,
  defineSchoolRead,
  refuse,
} from "../access/define-school-capability";
import { letsStudentsIn } from "../access/grants";
import { type SchoolsDb } from "../access/in-schools";
import { getRoleAccess } from "../access/roles";
import { getSchoolDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { deleteSchoolFiles, getSchoolFolder } from "../data/school-files";
import { holdSession, lockSession, placeSchema } from "../teaching/plan-place";
import { claimedFileSchema, getWorkFileName } from "../work/hand-in-task";
import { MOST_FILES } from "../work/work-file-names";
import { heldOn } from "./their-subjects";

const inSession = z.strictObject({ sessionId: uuidSchema() });
const oneOf = inSession.extend({ name: z.string() });

/** By name, each opened with its session's id. */
const photosSchema = z.object({ photos: z.array(z.string()), sessionId: z.string() });
export type BoardPhotos = z.output<typeof photosSchema>;

/**
 * Whose board it is: the class's own students, and whoever teaches it. A photo may catch a child's face, so somebody
 * who only looks after the whole school doesn't open it, though they reach the class.
 */
async function readOwnBoards({
  actor: { audience, personId },
  classId,
  db,
  now,
  school,
}: {
  actor: SchoolActor;
  classId: string | null;
  db: SchoolsDb;
  now: Date;
  school: SchoolFacts;
}): Promise<(classSubjectId: string | null) => boolean> {
  if (audience === "student") {
    return () => true;
  }

  const held = await db.query.schoolRoles.findMany({
    where: {
      AND: [
        heldOn(now),
        { OR: [{ classId: classId ?? "" }, { classSubject: { classId: classId ?? "" } }] },
      ],
      personId,
    },
  });

  const changes = Object.fromEntries(
    Object.entries(school.settings.roles).map(([role, { access }]) => [role, access]),
  );

  const teaches = held.filter(({ role }) => getRoleAccess({ changes, role }).teaching);

  return (classSubjectId) =>
    teaches.some((role) => role.classSubjectId === null || role.classSubjectId === classSubjectId);
}

/**
 * One more photo of what was on the board. `storeBoardPhoto` asks for it, and stores the photo where this says. The
 * device names each, so one sent twice is one. Where no student gets in nobody would see it, so none is kept.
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
    const isOwn = await readOwnBoards({ actor, classId, db, now, school });

    if (!letsStudentsIn(school) || !isOwn(classSubjectId)) {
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

/** Takes one out, such as one that caught a child's face. The photo goes before the row that names it. */
export const removeBoardPhoto = defineSchoolChange({
  alsoChanges: ["learning"],
  area: "teaching",
  input: oneOf,
  name: "removeBoardPhoto",
  output: photosSchema,
  run: async (
    { actor, db, now, school, target: { classId, classSubjectId } },
    { name, sessionId },
  ) => {
    const isOwn = await readOwnBoards({ actor, classId, db, now, school });

    if (!isOwn(classSubjectId)) {
      return refuse("notTheirs");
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

/** Where one is kept, for the class's own students and teachers. */
export const seeBoardPhoto = defineSchoolRead({
  area: "teaching",
  audiences: ["staff", "student"],
  input: oneOf,
  name: "seeBoardPhoto",
  output: z.object({ pathname: z.string().nullable() }),
  run: async (
    { actor, db, now, school, target: { classId, classSubjectId } },
    { name, sessionId },
  ) => {
    const isOwn = await readOwnBoards({ actor, classId, db, now, school });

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
        isOut && isOwn(classSubjectId)
          ? (photoUrls.find((pathname) => getWorkFileName(pathname) === name) ?? null)
          : null,
    };
  },
  target: ({ sessionId }) => ({ session: sessionId }),
});

/** The photos of every day of a class, for whoever teaches it to look at and take out. */
export const seeBoardPhotos = defineSchoolRead({
  area: "teaching",
  input: z.strictObject({ classId: uuidSchema() }),
  name: "seeBoardPhotos",
  output: z.object({ boards: z.array(photosSchema) }),
  run: async ({ actor, db, now, school }, { classId }) => {
    const isOwn = await readOwnBoards({ actor, classId, db, now, school });

    const sessions = await db.query.classSessions.findMany({
      columns: { classSubjectId: true, id: true, photoUrls: true },
      where: { classSubject: { classId }, photoUrls: { ne: [] } },
    });

    return {
      boards: sessions
        .filter(({ classSubjectId }) => isOwn(classSubjectId))
        .map(({ id, photoUrls }) => ({
          photos: photoUrls.map((url) => getWorkFileName(url)),
          sessionId: id,
        })),
    };
  },
  target: ({ classId }) => ({ class: classId }),
});
