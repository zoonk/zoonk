import "server-only";
import { randomUUIDv7 } from "node:crypto";
import { sql, tables } from "@zoonk/db";
import { chunk } from "@zoonk/utils/chunk";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { readTheirSubjects } from "../day/their-subjects";
import { ROWS_A_WRITE } from "../due/rows-a-write";
import { readSkillLevels } from "../skills/read-skill-levels";
import { assignmentContentSchemas } from "../work/assignment-content";
import { pinLesson } from "../work/give-lesson";
import {
  type LoadedActivity,
  isTheirsToGive,
  loadLessonToGive,
  loadSkillPractice,
  suitsAge,
  toSavedActivity,
} from "../work/given-activity";
import { type ClassToGive, pickReceivers, readClassToGive } from "../work/given-to";
import { toJson } from "../work/to-json";
import { type StopToGive, stopToGiveSchema, stopsToGiveSchema } from "./path-contract";
import { MOST_STOPS, type PathPlace, isOnPath } from "./path-shape";
import { isRunning, readPaths } from "./read-paths";

const MOST_ROWS = 60;
const MOST_IN_A_ROW = 200;

const pathToGiveSchema = z
  .strictObject({
    classSubjectId: uuidSchema(),
    enrollmentIds: z.array(uuidSchema()).min(1).max(MOST_IN_A_ROW),
    goalSkillId: uuidSchema(),
    stops: stopsToGiveSchema,
  })
  .meta({ id: "PathToGive" });

type PathToGive = z.output<typeof pathToGiveSchema>;

function loadStop(stop: StopToGive): Promise<LoadedActivity | null> {
  return stop.kind === "lesson" ? loadLessonToGive(stop.lessonId) : loadSkillPractice(stop);
}

const keyOf = (stop: StopToGive) => JSON.stringify(stop);

/** Each activity once, however many rows have it. */
async function loadAll(stops: readonly StopToGive[]) {
  const each = new Map(stops.map((stop) => [keyOf(stop), stop]));

  return new Map(
    await Promise.all([...each].map(async ([key, stop]) => [key, await loadStop(stop)] as const)),
  );
}

/** Two presses, or two teachers of a class, take turns with each student. */
async function holdPlaces(db: SchoolsDb, enrollmentIds: readonly string[]): Promise<void> {
  await db.execute(sql`
    SELECT id FROM enrollments WHERE id = ANY(${sql.param([...enrollmentIds])}::uuid[])
    ORDER BY id FOR NO KEY UPDATE`);
}

/** What's given on a path, ready to save. */
async function toRow({
  classSubjectId,
  db,
  enrollmentId,
  given,
  givenById,
  loaded,
  path,
}: {
  classSubjectId: string;
  db: SchoolsDb;
  enrollmentId: string;
  given: ClassToGive;
  givenById: string;
  loaded: LoadedActivity;
  path: PathPlace;
}) {
  if (loaded.kind === "lesson") {
    const { lesson, version } = loaded;
    await pinLesson({ db, lessonId: lesson.id, version, yearEnds: given.yearEnds });
  }

  const id = randomUUIDv7();
  const { content, ...saved } = toSavedActivity({ id, loaded });

  return {
    ...saved,
    classId: given.schoolClass.id,
    classSubjectId,
    content: toJson(assignmentContentSchemas[loaded.kind].parse(toJson(content))),
    enrollmentIds: [enrollmentId],
    givenById,
    id,
    kind: loaded.kind,
    path: toJson(path),
  };
}

/** Whatever refuses any other work refuses these too. */
async function checkStops({
  ages,
  db,
  loaded,
}: {
  ages: readonly (number | null)[];
  db: SchoolsDb;
  loaded: readonly (LoadedActivity | null | undefined)[];
}): Promise<LoadedActivity[]> {
  const found = loaded.flatMap((one) => one ?? []);

  if (found.length < loaded.length) {
    return refuse("notThere");
  }

  for (const one of found) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    if (!(await isTheirsToGive({ db, loaded: one }))) {
      return refuse("notThere");
    }
  }

  return ages.every((age) => found.every((one) => suitsAge(one, age)))
    ? found
    : refuse("tooOldForThem");
}

/** Who has no path open in a subject yet, each of them once. */
function pickWithout({
  open,
  paths,
}: {
  open: ReadonlySet<string>;
  paths: readonly PathToGive[];
}): { enrollmentId: string; path: PathToGive }[] {
  const taken = new Set(open);

  return paths.flatMap((path) =>
    path.enrollmentIds.flatMap((enrollmentId) => {
      const key = `${enrollmentId}:${path.classSubjectId}`;

      if (taken.has(key)) {
        return [];
      }

      taken.add(key);
      return [{ enrollmentId, path }];
    }),
  );
}

/**
 * Gives each student all the activities of a path at once. Whoever still has one open in the same subject keeps that
 * one and gets nothing new, so two presses give one path.
 */
export const givePaths = defineSchoolChange({
  alsoChanges: ["learning"],
  area: "work",
  input: z.strictObject({
    classId: uuidSchema(),
    paths: z.array(pathToGiveSchema).min(1).max(MOST_ROWS),
  }),
  isOnPhone: true,
  load: ({ paths }) => loadAll(paths.flatMap(({ stops }) => stops)),
  name: "givePaths",
  needsLessons: true,
  output: z.object({
    /** The students who got one. */
    givenTo: z.array(uuidSchema()),
    /** The ones who had one open already. */
    had: z.array(uuidSchema()),
  }),
  run: async ({ actor, db, loaded, now, school, teaches }, { classId, paths }) => {
    const given = await readClassToGive({ classId, db, now, school });

    if (!given.isYearOpen) {
      return refuse("yearClosed");
    }

    const subjectIds = [...new Set(paths.map(({ classSubjectId }) => classSubjectId))];

    const isTheirs = await readTheirSubjects({
      action: "change",
      area: "work",
      classId,
      db,
      now,
      personId: actor.personId,
      school,
    });

    const inClass = await db.query.classSubjects.findMany({
      columns: { id: true },
      where: { classId, id: { in: subjectIds } },
    });

    if (inClass.length < subjectIds.length || !subjectIds.every((id) => isTheirs(id))) {
      return refuse("notThere");
    }

    const all = [...new Set(paths.flatMap(({ enrollmentIds }) => enrollmentIds))];
    const receivers = pickReceivers({ enrollmentIds: all, given });

    if (!receivers) {
      return refuse("nobody");
    }

    await holdPlaces(db, all);

    const open = (await readPaths({ classId, db, enrollmentIds: all })).filter((path) =>
      isRunning(path),
    );

    const free = pickWithout({
      open: new Set(
        open.map(({ classSubjectId, enrollmentId }) => `${enrollmentId}:${classSubjectId}`),
      ),
      paths,
    });

    const personOf = new Map(given.enrollments.map(({ id, personId }) => [id, personId]));

    const levels = await readSkillLevels({
      db,
      now,
      personIds: free.map(({ enrollmentId }) => personOf.get(enrollmentId) ?? ""),
      school,
      skillIds: [...new Set(paths.map(({ goalSkillId }) => goalSkillId))],
      teaches,
    });

    const rows: Awaited<ReturnType<typeof toRow>>[] = [];

    for (const path of paths) {
      const { classSubjectId, goalSkillId, stops } = path;

      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      const activities = await checkStops({
        ages: receivers.flatMap(({ age, id }) => (path.enrollmentIds.includes(id) ? [age] : [])),
        db,
        loaded: stops.map((stop) => loaded.get(keyOf(stop))),
      });

      for (const { enrollmentId } of free.filter((one) => one.path === path)) {
        const id = randomUUIDv7();

        const answerIds =
          levels.find(
            ({ personId, skillId }) =>
              skillId === goalSkillId && personId === personOf.get(enrollmentId),
          )?.answerIds ?? [];

        for (const [position, activity] of activities.entries()) {
          rows.push(
            // oxlint-disable-next-line no-await-in-loop -- The same.
            await toRow({
              classSubjectId,
              db,
              enrollmentId,
              given,
              givenById: actor.personId,
              loaded: activity,
              path: { answerIds, goalSkillId, id, position },
            }),
          );
        }
      }
    }

    for (const some of chunk(rows, ROWS_A_WRITE)) {
      // oxlint-disable-next-line no-await-in-loop -- The same.
      await db.insert(tables.assignments).values(some);
    }

    const givenTo = [...new Set(free.map(({ enrollmentId }) => enrollmentId))];

    return {
      after: { to: givenTo.length },
      before: null,
      output: { givenTo, had: all.filter((id) => !givenTo.includes(id)) },
    };
  },
  target: ({ classId }) => ({ class: classId }),
});

/** Puts one more activity at the end of the path a student is on, which goes on from wherever they are. */
export const addToPath = defineSchoolChange({
  alsoChanges: ["learning"],
  area: "work",
  input: z.strictObject({
    /** Any activity of the path. */
    assignmentId: uuidSchema(),
    stop: stopToGiveSchema,
  }),
  isOnPhone: true,
  load: ({ stop }) => loadStop(stop),
  name: "addToPath",
  needsLessons: true,
  output: z.object({ assignmentId: uuidSchema() }),
  run: async ({ actor, db, loaded, now, school, target }, { assignmentId, stop }) => {
    const { classId, classSubjectId, forEnrollmentIds } = target;
    const [enrollmentId] = forEnrollmentIds;

    if (!classId || !classSubjectId || !enrollmentId) {
      return refuse("notThere");
    }

    const given = await readClassToGive({ classId, db, now, school });

    if (!given.isYearOpen) {
      return refuse("yearClosed");
    }

    const [receiver] = pickReceivers({ enrollmentIds: [enrollmentId], given }) ?? [];

    if (!receiver) {
      return refuse("nobody");
    }

    await holdPlaces(db, [enrollmentId]);

    const [path, ...earlier] = (
      await readPaths({ classId, db, enrollmentIds: [enrollmentId] })
    ).filter((one) => one.classSubjectId === classSubjectId);

    const last = path?.stops.at(-1);

    const isTheirs =
      path?.stops.some((one) => one.assignmentId === assignmentId) &&
      !earlier.some((one) => isRunning(one));

    // It was added from a page that's behind: they're on another path by now, or somebody put the same thing on it.
    if (!path || !last || !isTheirs || isOnPath(path.stops, stop)) {
      return refuse("notThere");
    }

    if (path.stops.length >= MOST_STOPS) {
      return refuse("pathFull");
    }

    const [activity] = await checkStops({ ages: [receiver.age], db, loaded: [loaded] });

    if (!activity) {
      return refuse("notThere");
    }

    const row = await toRow({
      classSubjectId,
      db,
      enrollmentId,
      given,
      givenById: actor.personId,
      loaded: activity,
      path: {
        answerIds: path.answerIds,
        goalSkillId: path.goalSkillId,
        id: path.id,
        position: last.position + 1,
      },
    });

    await db.insert(tables.assignments).values(row);

    return {
      after: { enrollmentId, title: row.title },
      before: null,
      output: { assignmentId: row.id },
    };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});
