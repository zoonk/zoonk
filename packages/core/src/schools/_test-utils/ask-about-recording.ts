import { eq, foundRow, tables } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { readAssignmentContent } from "../work/assignment-content";

export const RECORDING_WORDS = [{ speaker: "Guide", text: "The wheel came before the cart." }];

/** Puts one recording before the questions a class was given. */
export async function askAboutRecording({
  assignmentId,
  db,
}: {
  assignmentId: string;
  db: SchoolsDb;
}) {
  const row = foundRow(await db.query.assignments.findFirst({ where: { id: assignmentId } }));
  const { questions, versions } = readAssignmentContent({ content: row.content, kind: "test" });

  const set = {
    count: questions.length,
    id: assignmentId,
    kind: "audio",
    listening: {
      audio: { durationMs: 40_000, url: "https://example.com/wheels.mp3" },
      plays: 2,
      task: null,
      title: "How wheels began",
      transcript: RECORDING_WORDS,
    },
    source: null,
    text: null,
    title: null,
    visual: null,
  };

  const content = {
    questions: questions.map((question, position) => ({ ...question, set: { ...set, position } })),
    versions,
  };

  foundRow(
    await db
      .update(tables.assignments)
      .set({ content })
      .where(eq(tables.assignments.id, assignmentId))
      .returning({ id: tables.assignments.id }),
  );
}
