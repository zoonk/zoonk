import "server-only";
import { getSession } from "../../users/get-session";
import { workInSchool } from "../access/work-in-school";
import { getAdult, joinProvenPerson } from "../invitations/join-person";
import {
  type ProvenContact,
  type StartedSchoolSession,
  startFamilySession,
} from "../sessions/start-school-session";

/** Someone is signed in here, who says first whether the children go to that account. */
type AdultHere = { name: string; status: "adultSignedIn" };

export type FamilyCodeAnswer =
  | AdultHere
  | Extract<StartedSchoolSession, { status: "ready" }>
  | { status: "gone" | "joined" | "notFound" | "wrong" };

export async function findAdultHere(): Promise<AdultHere | null> {
  const session = await getSession();

  return session && !session.user.isAnonymous
    ? { name: session.user.name || session.user.email, status: "adultSignedIn" }
    : null;
}

type ProvenPerson = ProvenContact & { personId: string };

/**
 * Two parents who share an address are still two people, so an account becomes one of them at a school: who it is
 * there already, or the first. Joining both would make one record of the two.
 */
async function joinOneOf({
  people,
  schoolId,
  userId,
}: {
  people: readonly ProvenPerson[];
  schoolId: string;
  userId: string;
}): Promise<boolean> {
  const own = await workInSchool(schoolId, ({ db }) =>
    db.schoolLogin.count({
      where: { personId: { in: people.map(({ personId }) => personId) }, userId },
    }),
  );

  const [first] = people;
  return Boolean(own) || (first !== undefined && joinProvenPerson(first));
}

async function joinAccount(proven: readonly ProvenPerson[]): Promise<boolean> {
  const adult = await getAdult();

  if (!adult) {
    return false;
  }

  const joined = await Promise.all(
    [...Map.groupBy(proven, ({ schoolId }) => schoolId)].map(([schoolId, people]) =>
      joinOneOf({ people, schoolId, userId: adult.userId }),
    ),
  );

  return joined.includes(true);
}

/** For whoever proved a phone or address is theirs: their children, on this device or in their own account. */
export async function openFamilyPage({
  joinsAccount,
  proven,
}: {
  joinsAccount: boolean;
  proven: readonly ProvenPerson[];
}): Promise<FamilyCodeAnswer> {
  await Promise.all(
    proven.map(({ contactId, schoolId }) =>
      workInSchool(schoolId, ({ db }) =>
        db.contact.updateMany({ data: { verifiedAt: new Date() }, where: { id: contactId } }),
      ),
    ),
  );

  // Someone signed in as a teacher elsewhere stays signed in, and finds their children beside their classes.
  if (joinsAccount && (await joinAccount(proven))) {
    return { status: "joined" };
  }

  const started = await startFamilySession(proven);
  return started.status === "ready" ? started : { status: "notFound" };
}
