import "server-only";
import { foundRow } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { readAssignmentContent } from "../work/assignment-content";
import { type StuckGroup } from "./find-groups";

export type GivenChoice = { misconception: string | null; picked: string; question: string };

type Choice = NonNullable<StuckGroup["choice"]>;

/** The words of a choice some students made, from the copy of the question they were given. */
export async function readGivenChoice({
  choice: { assignmentId, picked, questionKey },
  db,
}: {
  choice: Choice;
  db: SchoolsDb;
}): Promise<GivenChoice | null> {
  const { content, kind } = foundRow(
    await db.query.assignments.findFirst({
      columns: { content: true, kind: true },
      where: { id: assignmentId },
    }),
  );

  if (kind === "lesson") {
    const asked = readAssignmentContent({ content, kind }).questions.find(
      ({ id }) => id === questionKey,
    );

    const text = typeof picked === "string" ? picked : asked?.options[picked];
    return asked && text ? { misconception: null, picked: text, question: asked.question } : null;
  }

  if (kind !== "practice" && kind !== "quickCheck" && kind !== "test") {
    return null;
  }

  const question = readAssignmentContent({ content, kind }).questions.find(
    ({ id }) => id === questionKey,
  );

  if (question?.format !== "multipleChoice") {
    return null;
  }

  const option = typeof picked === "number" ? question.content.options[picked] : undefined;

  return option
    ? {
        misconception: option.misconception,
        picked: option.text,
        question: question.content.question,
      }
    : null;
}
