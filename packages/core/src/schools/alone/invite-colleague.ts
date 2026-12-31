import "server-only";
import { foundRow, tables } from "@zoonk/db";
import { z } from "zod";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { readPersonName } from "../imports/read-person-name";
import { claimEmails } from "../invitations/claim-emails";
import { keepEmail } from "../invitations/keep-email";
import { makeInvitations } from "../invitations/make-invitations";
import { toSchoolSearch } from "../official-schools/official-school";
import { liveRole } from "../roles/role-rules";
import { COLLEAGUE_ROLE } from "./close-admission";

/**
 * The colleague as somebody of the space, with no right of any kind there. One who's still here from a request that our
 * team turned down or stopped is the same person, or their account would be somebody else's already.
 */
export async function addColleague({
  db,
  email,
  language,
  name,
}: {
  db: SchoolsDb;
  email: string;
  language: string;
  name: string;
}): Promise<string> {
  const known = await db.query.schoolPeople.findFirst({
    columns: { id: true },
    where: {
      contacts: { address: email, stoppedAt: { isNull: true } },
      roles: { ...liveRole(new Date()), role: COLLEAGUE_ROLE },
    },
  });

  if (known) {
    return known.id;
  }

  const read = readPersonName({ language, text: name }) ?? {
    calledName: null,
    familyName: null,
    givenName: name,
  };

  const { id } = foundRow(
    await db
      .insert(tables.schoolPeople)
      .values({ ...read, searchName: toSchoolSearch(read.givenName, read.familyName) })
      .returning({ id: tables.schoolPeople.id }),
  );

  await db
    .insert(tables.schoolRoles)
    .values({ personId: id, reach: "school", role: COLLEAGUE_ROLE });

  await keepEmail({ db, email, personId: id });
  return id;
}

export const letterSchema = z.object({
  /** It was just emailed, so it isn't sent again. */
  isOnItsWay: z.boolean(),
});

/** One letter to the colleague, counted with everything else this space emails. */
export async function inviteColleague({
  actorId,
  colleague: { email, id, name },
  db,
  now,
  school,
}: {
  actorId: string;
  colleague: { email: string; id: string; name: string };
  db: SchoolsDb;
  now: Date;
  school: SchoolFacts;
}): Promise<z.output<typeof letterSchema>> {
  const [invited] = await makeInvitations({
    db,
    isNew: false,
    now,
    people: [{ email, id, name, roles: [COLLEAGUE_ROLE] }],
  });

  if (!invited) {
    throw new Error(`No invitation was made for the colleague of ${school.id}`);
  }

  const { isOnItsWay } = invited;
  await claimEmails({ count: isOnItsWay ? 0 : 1, db, personId: actorId, school });
  return { isOnItsWay };
}
