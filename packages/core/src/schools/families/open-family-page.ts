import "server-only";
import { eq, tables } from "@zoonk/db";
import { workInSchool } from "../access/work-in-school";
import { type JoinedFamily, joinProvenPerson } from "../invitations/join-person";
import { isChildsEmail } from "../people/student-emails";
import {
  type ProvenContact,
  type StartedSchoolSession,
  startFamilySession,
} from "../sessions/start-school-session";

export type FamilyCodeAnswer =
  /** `adultSignedIn` says first whether the children go to that account. */
  | Extract<StartedSchoolSession, { status: "adultSignedIn" | "ready" }>
  /** Already somebody else at that school, by name, so nothing was saved. The same code opens the page without the account. */
  | Extract<JoinedFamily, { status: "otherPerson" }>
  | { status: "gone" | "joined" | "notFound" | "wrong" };

type ProvenPerson = ProvenContact & { personId: string };

async function joinAccount(proven: readonly ProvenPerson[]): Promise<JoinedFamily | null> {
  const joined = await Promise.all(
    [...Map.groupBy(proven, ({ schoolId }) => schoolId)].map(([schoolId, people]) =>
      joinProvenPerson({ personIds: people.map(({ personId }) => personId), schoolId }),
    ),
  );

  return (
    joined.find(({ status }) => status === "joined") ??
    joined.find(({ status }) => status === "otherPerson") ??
    null
  );
}

/**
 * The ones that are the adult's alone. Every way to a family's page ends here, so an address their child logs in with
 * opens none of them, whoever wrote it and when.
 */
async function listTheirs(proven: readonly ProvenPerson[]): Promise<ProvenPerson[]> {
  const checked = await Promise.all(
    proven.map((one) =>
      workInSchool(one.schoolId, async ({ db }) => {
        const contact = await db.query.contacts.findFirst({ where: { id: one.contactId } });

        if (
          !contact ||
          (await isChildsEmail(db, { address: contact.address, adultId: one.personId }))
        ) {
          return null;
        }

        await db
          .update(tables.contacts)
          .set({ verifiedAt: new Date() })
          .where(eq(tables.contacts.id, contact.id));

        return one;
      }),
    ),
  );

  return checked.flatMap((one) => one ?? []);
}

/** For whoever proved a phone or address is theirs: their children, on this device or in their own account. */
export async function openFamilyPage({
  joinsAccount,
  proven,
}: {
  joinsAccount: boolean;
  proven: readonly ProvenPerson[];
}): Promise<FamilyCodeAnswer> {
  const theirs = await listTheirs(proven);

  // Someone signed in as a teacher elsewhere stays signed in, and finds their children beside their classes.
  const joined = joinsAccount ? await joinAccount(theirs) : null;

  if (joined) {
    return joined;
  }

  const started = await startFamilySession(theirs);
  return started.status === "ready" ? started : { status: "notFound" };
}
