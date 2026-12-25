import { foundRow, tables } from "@zoonk/db";
import { type SystemDb } from "../access/system-db";

const DAY = new Date("2026-03-02");

function find<Row extends { id: string }>(
  rows: readonly Row[],
  isTheirs: (row: Row) => boolean,
): string {
  return rows.find((row) => isTheirs(row))?.id ?? "";
}

const nobodys = () => "";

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
    const assignment = foundRow(await db.insert(tables.teamsAssignments).values(attrs).returning());

    if (them.length > 0) {
      await db
        .insert(tables.teamsAssignmentTargets)
        .values(them.map(({ id }) => ({ assignmentId: assignment.id, personId: id })));
    }

    return db
      .insert(tables.teamsWorks)
      .values(
        them.map(({ id }) => ({ assignmentId: assignment.id, kind: attrs.kind, personId: id })),
      )
      .returning();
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

  const alone = foundRow(
    await db
      .insert(tables.teamsTrainings)
      .values({ isOpen: true, state: "ready", title: "How we answer customers" })
      .returning(),
  );

  // One after the other, so two worlds list them in the same order.
  const languages = await giveEach({ kind: "language", language: "es" });
  const tasks = await giveEach({ kind: "task", words: "Get your headset from Ruth" });

  const [parts, notes] = await Promise.all([
    db
      .insert(tables.teamsOwnParts)
      .values(
        them.map(({ userId }) => ({
          doneAt: DAY,
          language: "en",
          lessonId,
          lessonVersion: 1,
          position: 0,
          trainingId: alone.id,
          userId,
        })),
      )
      .returning(),
    db
      .insert(tables.teamsNotes)
      .values(
        them.map(({ id }) => ({
          answer: "By phone, since March.",
          answeredAt: DAY,
          fromId: id,
          kind: "question",
          words: "Do we still do this by email?",
        })),
      )
      .returning(),
    db
      .insert(tables.teamsEditions)
      .values({ courseId, language: "en", readyAt: DAY, trainingId: alone.id })
      .returning()
      .then(foundRow),
  ]);

  const asked = await db
    .insert(tables.teamsNotes)
    .values(
      them.map(({ id }) => ({
        fromId: id,
        kind: "wrong",
        photoUrl: "sources/tape.jpg",
        toId: id,
        words: "It's the paper tape now.",
      })),
    )
    .returning();

  return {
    askedOf: (persona: string) => find(asked, ({ toId }) => toId === people[persona]?.id),
    languageOf: (persona: string) =>
      find(languages, ({ personId }) => personId === people[persona]?.id),
    noteOf: (persona: string) => find(notes, ({ fromId }) => fromId === people[persona]?.id),
    partOf: (persona: string) => find(parts, ({ userId }) => userId === people[persona]?.userId),
    taskOf: (persona: string) => find(tasks, ({ personId }) => personId === people[persona]?.id),
  };
}
