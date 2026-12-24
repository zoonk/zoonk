import { type SystemDb } from "../access/system-db";

const DAY = new Date("2026-03-02");

function find<Row extends { id: string }>(
  rows: readonly Row[],
  isTheirs: (row: Row) => boolean,
): string {
  return rows.find((row) => isTheirs(row))?.id ?? "";
}

const nobodys = () => "";

/** Besides the course: a language, a task, an answered question, one that waits for them and an open course each of them took alone. */
export async function makeOwnThings<Name extends string>({
  courseId,
  db,
  isEmpty,
  lessonId,
  people,
  personas,
}: {
  courseId: string;
  db: SystemDb;
  /** Nobody has any, so what a test counts is only what it gave. */
  isEmpty: boolean;
  lessonId: string;
  people: Readonly<Record<string, { id: string; userId: string } | undefined>>;
  personas: readonly Name[];
}) {
  const them = isEmpty ? [] : personas.flatMap((persona) => people[persona] ?? []);

  const giveEach = async (attrs: {
    kind: "language" | "task";
    language?: string;
    words?: string;
  }) => {
    const assignment = await db.teamsAssignment.create({ data: attrs });

    await db.teamsAssignmentTarget.createMany({
      data: them.map(({ id }) => ({ assignmentId: assignment.id, personId: id })),
    });

    return db.teamsWork.createManyAndReturn({
      data: them.map(({ id }) => ({ assignmentId: assignment.id, kind: attrs.kind, personId: id })),
    });
  };

  if (isEmpty) {
    return {
      askedOf: nobodys,
      languageOf: nobodys,
      noteOf: nobodys,
      partOf: nobodys,
      taskOf: nobodys,
    };
  }

  const alone = await db.teamsTraining.create({
    data: { isOpen: true, state: "ready", title: "How we answer customers" },
  });

  // One after the other, so two worlds list them in the same order.
  const languages = await giveEach({ kind: "language", language: "es" });
  const tasks = await giveEach({ kind: "task", words: "Get your headset from Ruth" });

  const [parts, notes] = await Promise.all([
    db.teamsOwnPart.createManyAndReturn({
      data: them.map(({ userId }) => ({
        doneAt: DAY,
        language: "en",
        lessonId,
        lessonVersion: 1,
        position: 0,
        trainingId: alone.id,
        userId,
      })),
    }),
    db.teamsNote.createManyAndReturn({
      data: them.map(({ id }) => ({
        answer: "By phone, since March.",
        answeredAt: DAY,
        fromId: id,
        kind: "question" as const,
        words: "Do we still do this by email?",
      })),
    }),
    db.teamsEdition.create({
      data: { courseId, language: "en", readyAt: DAY, trainingId: alone.id },
    }),
  ]);

  const asked = await db.teamsNote.createManyAndReturn({
    data: them.map(({ id }) => ({
      fromId: id,
      kind: "wrong" as const,
      photoUrl: "sources/tape.jpg",
      toId: id,
      words: "It's the paper tape now.",
    })),
  });

  return {
    /** What waits for their answer. */
    askedOf: (persona: string) => find(asked, ({ toId }) => toId === people[persona]?.id),
    languageOf: (persona: string) =>
      find(languages, ({ personId }) => personId === people[persona]?.id),
    noteOf: (persona: string) => find(notes, ({ fromId }) => fromId === people[persona]?.id),
    /** Their part of the course they took alone. */
    partOf: (persona: string) => find(parts, ({ userId }) => userId === people[persona]?.userId),
    taskOf: (persona: string) => find(tasks, ({ personId }) => personId === people[persona]?.id),
  };
}
