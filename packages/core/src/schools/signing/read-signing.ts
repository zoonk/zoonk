import "server-only";
import { type SchoolsDb } from "../access/in-schools";
import { type SignedQuestions, type Signing } from "../places/signing-schema";
import { findSignedQuestions, findSigning } from "./find-signing";

type Whose = { db: Pick<SchoolsDb, "schoolPerson">; personId: string };

async function readChoice({ db, personId }: Whose): Promise<Pick<Signing, "isOn" | "personId">> {
  const { wantsSigning } = await db.schoolPerson.findUniqueOrThrow({
    select: { wantsSigning: true },
    where: { id: personId },
  });

  return { isOn: wantsSigning, personId };
}

/** What signs a lesson for this student. Nothing of theirs is read where there's no translator. */
export async function readSigning({
  db,
  personId,
  ...asked
}: Parameters<typeof findSigning>[0] & Whose): Promise<Signing | null> {
  const signing = findSigning(asked);
  return signing && { ...signing, ...(await readChoice({ db, personId })) };
}

/** The same for a page of questions. */
export async function readSignedQuestions({
  db,
  personId,
  ...asked
}: Parameters<typeof findSignedQuestions>[0] & Whose): Promise<SignedQuestions | null> {
  const found = findSignedQuestions(asked);

  return (
    found && {
      questionIds: found.questionIds,
      signing: { ...found.signing, ...(await readChoice({ db, personId })) },
    }
  );
}
