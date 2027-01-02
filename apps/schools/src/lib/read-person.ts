import "server-only";
import { getPerson } from "@zoonk/core/schools/people/get-people";
import { getMyAreas } from "@zoonk/core/schools/schools/my-schools";
import { isUuid } from "@zoonk/utils/uuid";
import { notFound } from "next/navigation";
import { readyOrMissing } from "./ready-or-missing";

/**
 * Somebody at a school, with what whoever is reading may do about them. `wide` is what they may do for the whole
 * school, and not only in their own classes. Null for whoever isn't signed in.
 */
export async function readPerson(personId: string) {
  if (!isUuid(personId)) {
    notFound();
  }

  const answer = await getPerson({ personId });

  if (answer.status === "signedOut") {
    return null;
  }

  const person = readyOrMissing(answer);

  const [areas, wide] = await Promise.all([
    getMyAreas({ schoolId: person.schoolId }),
    getMyAreas({ isWide: true, schoolId: person.schoolId }),
  ]);

  return { areas, isStudent: person.enrollments.length > 0, person, wide };
}

export type ReadPerson = NonNullable<Awaited<ReturnType<typeof readPerson>>>;
