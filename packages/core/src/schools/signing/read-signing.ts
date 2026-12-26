import "server-only";
import { foundRow } from "@zoonk/db";
import { type ReadsOf } from "../access/in-schools";
import { type SignedQuestions, type Signing } from "../places/signing-schema";
import { findSignedQuestions, findSigning } from "./find-signing";

const MATH = "math";

type Whose = {
  classSubjectId: string;
  db: ReadsOf<"classSubjects" | "schoolPeople">;
  personId: string;
};

/** Read only for a student who has it on, so nobody else waits for it. */
export async function isInMath({
  classSubjectId,
  db,
}: Pick<Whose, "classSubjectId"> & { db: ReadsOf<"classSubjects"> }): Promise<boolean> {
  const subject = await db.query.classSubjects.findFirst({
    columns: { subjectKey: true },
    where: { id: classSubjectId },
  });

  return subject?.subjectKey === MATH;
}

async function readChoice({
  classSubjectId,
  db,
  personId,
}: Whose): Promise<Omit<Signing, "name" | "translator">> {
  const { wantsSigning: isOn } = foundRow(
    await db.query.schoolPeople.findFirst({
      columns: { wantsSigning: true },
      where: { id: personId },
    }),
  );

  const isMath = isOn && (await isInMath({ classSubjectId, db }));
  return { classSubjectId, isMath, isOn, personId };
}

/** What signs a lesson for this student. Nothing of theirs is read where there's no translator. */
export async function readSigning({
  language,
  school,
  ...whose
}: Parameters<typeof findSigning>[0] & Whose): Promise<Signing | null> {
  const signing = findSigning({ language, school });
  return signing && { ...signing, ...(await readChoice(whose)) };
}

/** The same for a page of questions. */
export async function readSignedQuestions({
  questions,
  school,
  ...whose
}: Parameters<typeof findSignedQuestions>[0] & Whose): Promise<SignedQuestions | null> {
  const found = findSignedQuestions({ questions, school });

  return (
    found && {
      questionIds: found.questionIds,
      signing: { ...found.signing, ...(await readChoice(whose)) },
    }
  );
}
