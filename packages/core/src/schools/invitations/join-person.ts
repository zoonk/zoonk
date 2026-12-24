import "server-only";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getSession } from "../../users/get-session";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolTag } from "../access/school-tags";
import { type FoundTarget } from "../access/targets";
import { type SchoolCaller, getSchoolCaller } from "../access/who";
import { workInSchool } from "../access/work-in-school";
import { writeSchoolHistory } from "../history/write-history";
import { toFullName } from "../keys/key-students";
import { liveRole } from "../roles/role-rules";
import { joinRecords } from "./join-records";

const NAMES = { calledName: true, familyName: true, givenName: true } as const;

type Invited = { personId: string; schoolId: string };

export type Adult = Extract<SchoolCaller, { kind: "adult" }>;

export async function getAdult(): Promise<Adult | null> {
  const caller = await getSchoolCaller();
  return caller?.kind === "adult" ? caller : null;
}

/**
 * Whether the school wrote this account's own address on the invited record. Paper and links get into other
 * hands, and whoever is already in the school under another record would take this person's children with them.
 */
export async function isWrittenAsThem({
  db,
  personId,
}: {
  db: SchoolsDb;
  personId: string;
}): Promise<boolean> {
  const session = await getSession();

  if (!session?.user.emailVerified) {
    return false;
  }

  const address = session.user.email.toLowerCase();
  const where = { address, channel: "email" as const, personId, stoppedAt: null };
  return (await db.contact.count({ where })) > 0;
}

function toPersonTarget({ personId, schoolId }: Invited): FoundTarget {
  return {
    classId: null,
    classSubjectId: null,
    forEnrollmentIds: [],
    id: personId,
    message: null,
    ownerId: null,
    personId,
    schoolId,
  };
}

/**
 * Makes this account that person at the school. Someone who's already there under another record gets what the
 * person has, only when they proved it's them: "otherPerson" saves nothing.
 */
export async function joinPerson({
  adult,
  db,
  isProven,
  personId,
  schoolId,
}: Invited & {
  adult: Adult;
  db: SchoolsDb;
  /** A code sent to the person's own phone or address came back right. */
  isProven: boolean;
}): Promise<"otherPerson" | "ready"> {
  const now = new Date();

  await db.schoolLogin.createMany({
    data: { personId, userId: adult.userId },
    skipDuplicates: true,
  });

  const login = await db.schoolLogin.findUniqueOrThrow({
    include: { person: { select: NAMES } },
    where: { userSchool: { schoolId, userId: adult.userId } },
  });

  const isSomeoneElse = login.personId !== personId;

  // Nothing was saved yet: their login was there before.
  if (isSomeoneElse && !isProven && !(await isWrittenAsThem({ db, personId }))) {
    return "otherPerson";
  }

  const actor = { name: toFullName(login.person), personId: login.personId, role: "" };

  const children = isSomeoneElse
    ? await joinRecords({ db, from: personId, now, to: login.personId })
    : [];

  // Whose adult changed is read where custody is, whatever changed it.
  for (const { childId, mayPickUp, maySee } of children) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    await writeSchoolHistory({
      db,
      entry: {
        action: "change",
        actor,
        after: { adultId: login.personId, mayPickUp, maySee },
        area: "custody",
        before: { adultId: personId, mayPickUp, maySee },
        capability: "joinSchool",
        target: toPersonTarget({ personId: childId, schoolId }),
      },
    });
  }

  await writeSchoolHistory({
    db,
    entry: {
      action: "change",
      actor,
      after: { joined: true },
      area: "roles",
      before: null,
      capability: "joinSchool",
      target: toPersonTarget({ personId, schoolId }),
    },
  });

  return "ready";
}

export function clearJoined(schoolId: string): void {
  revalidateCacheTags([
    getSchoolTag({ area: "people", schoolId }),
    getSchoolTag({ area: "roles", schoolId }),
  ]);
}

/**
 * Someone with an account who proved a family's phone or address is theirs: their children join what they
 * already have here, with nobody logging out of anything.
 */
export async function joinProvenPerson({ personId, schoolId }: Invited): Promise<boolean> {
  const adult = await getAdult();

  const joined =
    adult &&
    (await workInSchool(schoolId, async ({ db }) => {
      const roles = await db.schoolRole.count({ where: { ...liveRole(new Date()), personId } });

      // A phone proves whose family it is. A job here comes only with an invitation made for it.
      return roles === 0 && joinPerson({ adult, db, isProven: true, personId, schoolId });
    }));

  if (joined === "ready") {
    clearJoined(schoolId);
  }

  return joined === "ready";
}
