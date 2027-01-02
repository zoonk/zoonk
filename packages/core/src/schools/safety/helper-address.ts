import "server-only";
import { db } from "@zoonk/db";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import { workInSchool } from "../access/work-in-school";
import { readTeacherAlone } from "../alone/open-admission";
import { findPlace } from "../places/find-place";
import { type HelperToTell } from "./tell-helpers";

export type HelperAddress = {
  email: string;
  language: string;
  school: string;
  /** Whose students they are, in a space of one teacher. Null at a school. */
  teacher: { isThem: boolean; name: string } | null;
};

/** Where to write to someone who answers: the account they sign in with. Null for one who has none. */
export async function readHelperAddress({
  personId,
  schoolId,
}: HelperToTell): Promise<HelperAddress | null> {
  const login = await db.query.schoolLogins.findFirst({
    columns: {},
    where: { personId, schoolId },
    with: { user: { columns: { email: true } } },
  });

  if (!login) {
    return null;
  }

  return workInSchool(schoolId, async ({ db: client, school }) => {
    const person = await client.query.schoolPeople.findFirst({ where: { id: personId } });
    const teacher = school.kind === "solo" ? await readTeacherAlone(client) : null;
    const { languages } = findPlace({ changes: school.settings.place, code: school.place });

    return {
      email: login.user.email,
      language: person?.languages[0] ?? languages[0] ?? DEFAULT_LOCALE,
      school: school.name,
      teacher: teacher && { isThem: teacher.personId === personId, name: teacher.name },
    };
  });
}
