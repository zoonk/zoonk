import "server-only";
import { type Assignment, sql } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { type SchoolsDb } from "../access/in-schools";
import { isWorkDone } from "../work/work-decision";
import { ON_A_PATH, readPathPlace } from "./path-shape";

/** One activity of a path that's given. */
type PathStop = Pick<Assignment, "lessonId" | "title"> & {
  assignmentId: string;
  isDone: boolean;
  /** Its student began it, so it can't be taken out. */
  isOpened: boolean;
  kind: "lesson" | "practice";
  position: number;
  /** What its questions are on. Null for a lesson, which goes by its own name. */
  skillId: string | null;
};

/** One student's path in one subject, with its activities in order. */
export type StudentPath = {
  answerIds: string[];
  classSubjectId: string;
  enrollmentId: string;
  /** When its last activity ended. Null while there's one left to do. */
  finishedAt: Date | null;
  givenAt: Date;
  goalSkillId: string;
  id: string;
  stops: PathStop[];
};

/** A practice on a path asks about one skill alone, so any of its questions says which. */
const ASKED_SKILL = {
  skillId: (row: { content: unknown }) =>
    sql<string | null>`${row.content}->'questions'->0->>'skillId'`,
} as const;

function byTime(a: Date, b: Date): number {
  return a.getTime() - b.getTime();
}

function findFirstEnd(works: readonly { finishedAt: Date | null }[]): Date | undefined {
  return works.flatMap(({ finishedAt }) => finishedAt ?? []).toSorted(byTime)[0];
}

/** The paths of these students in a class, each one's newest first. */
export async function readPaths({
  classId,
  db,
  enrollmentIds,
}: {
  classId: string;
  db: SchoolsDb;
  enrollmentIds: readonly string[];
}): Promise<StudentPath[]> {
  if (enrollmentIds.length === 0) {
    return [];
  }

  const rows = await db.query.assignments.findMany({
    columns: {
      classSubjectId: true,
      createdAt: true,
      enrollmentIds: true,
      id: true,
      kind: true,
      lessonId: true,
      path: true,
      title: true,
    },
    extras: ASKED_SKILL,
    where: { ...ON_A_PATH, classId, enrollmentIds: { arrayOverlaps: [...enrollmentIds] } },
    with: { works: { columns: { decision: true, finishedAt: true, state: true, try: true } } },
  });

  const placed = rows.flatMap((row) => {
    const place = readPathPlace(row);
    return place ? [{ ...row, place }] : [];
  });

  return [...Map.groupBy(placed, ({ place }) => place.id)]
    .flatMap(([id, own]): StudentPath[] => {
      const inOrder = own.toSorted((a, b) => a.place.position - b.place.position);
      const [first] = inOrder;
      const isFinished = inOrder.every(({ works }) => isWorkDone(works));

      // Another try of one that's done takes nothing back.
      const ends = inOrder.flatMap(({ createdAt, works }) => findFirstEnd(works) ?? createdAt);

      return first
        ? [
            {
              answerIds: first.place.answerIds,
              classSubjectId: first.classSubjectId,
              enrollmentId: first.enrollmentIds[0] ?? "",
              finishedAt: isFinished ? (ends.toSorted(byTime).at(-1) ?? null) : null,
              givenAt: first.createdAt,
              goalSkillId: first.place.goalSkillId,
              id,
              stops: inOrder.map(
                ({ id: assignmentId, kind, lessonId, place, skillId, title, works }) => ({
                  assignmentId,
                  isDone: isWorkDone(works),
                  isOpened: works.length > 0,
                  kind: kind === "lesson" ? "lesson" : "practice",
                  lessonId,
                  position: place.position,
                  skillId,
                  title,
                }),
              ),
            },
          ]
        : [];
    })
    .toSorted((a, b) => byTime(b.givenAt, a.givenAt));
}

/** A finished path is news for a while, and then it's only something they did. */
const DAYS_SHOWN = 14;

/** Whether a student's newest path still says where they are. */
export function isPathShown({ finishedAt }: Pick<StudentPath, "finishedAt">, now: Date): boolean {
  return finishedAt === null || now.getTime() - finishedAt.getTime() < DAYS_SHOWN * MS_PER_DAY;
}

/** What a path still asks of its student. A finished one stays theirs, and another may be given. */
export const isRunning = ({ finishedAt }: Pick<StudentPath, "finishedAt">) => finishedAt === null;
