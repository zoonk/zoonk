import "server-only";
import { prisma } from "@zoonk/db";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import { workInSchool } from "../access/work-in-school";
import { findPlace } from "../places/find-place";
import { type HelperToTell } from "./tell-helpers";

/** Where to write to someone who answers: the account they sign in with. Null for one who has none. */
export async function readHelperAddress({
  personId,
  schoolId,
}: HelperToTell): Promise<{ email: string; language: string; school: string } | null> {
  const login = await prisma.schoolLogin.findFirst({
    select: { user: { select: { email: true } } },
    where: { personId, schoolId },
  });

  return (
    login &&
    workInSchool(schoolId, async ({ db, school }) => {
      const person = await db.schoolPerson.findUnique({ where: { id: personId } });
      const { languages } = findPlace({ changes: school.settings.place, code: school.place });

      return {
        email: login.user.email,
        language: person?.languages[0] ?? languages[0] ?? DEFAULT_LOCALE,
        school: school.name,
      };
    })
  );
}
