import "server-only";
import { eq, foundRow, matching, sql, tables } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { workInSchool } from "../access/work-in-school";
import { beginTrialOnEntry } from "../billing/start-trial";
import { NAME_PARTS, getFirstName, getFullName } from "../day/shown-name";
import { JOB_COLUMNS, type SchoolJob, nameJobs } from "../roles/jobs";
import { liveRole } from "../roles/role-rules";
import { findSchoolPlace } from "../schools/school-place";
import { enterMailbox, keepOwner } from "./enter-mailbox";
import {
  type Invitation,
  type InvitationProof,
  type NotOpen,
  findInvitation,
  isStillTheirs,
} from "./find-invitation";
import { type HolderAnswer, checkHolder, findHolder } from "./holder-code";
import { nameNewAccount } from "./invited-name";
import {
  type Adult,
  clearJoined,
  getAdult,
  isSamePerson,
  isWrittenAsThem,
  joinPerson,
} from "./join-person";

export { type InvitationProof } from "./find-invitation";

export type SeenInvitation = {
  /** Adults see whose family they're in. */
  children: { name: string; relation: string }[];
  /** This account is already that person here, so there's nothing to join. */
  isIn: boolean;
  /** Nothing says whose account joins: nobody is signed in, and it wasn't opened from the email it went in. */
  needsLogin: boolean;
  /** Null for a link somebody joined with before: until they're back in, it says whose school it is and no more. */
  person: string | null;
  jobs: SchoolJob[];
  school: { color: string | null; crestUrl: string | null; name: string };
};

/** The invitation, and whoever is here for it, when somebody is. */
async function openInvitation(proof: InvitationProof) {
  const signedIn = await getAdult();
  const found = await findInvitation({ adult: signedIn, proof });

  return typeof found === "string"
    ? found
    : { adult: await keepOwner({ adult: signedIn, mailbox: found.mailbox }), found };
}

/** Who an invitation is for and where, before anything is saved. */
export async function seeInvitation(
  proof: InvitationProof,
): Promise<{ invitation: SeenInvitation; status: "ready" } | { status: NotOpen }> {
  const opened = await openInvitation(proof);

  if (typeof opened === "string") {
    return { status: opened };
  }

  const { adult, found } = opened;
  const { mailbox, personId, schoolId } = found;

  const ownId = adult?.places.find((place) => place.schoolId === schoolId)?.personId ?? personId;
  const holder = ownId === personId ? null : await findHolder(found);

  const invitation = await workInSchool(schoolId, async ({ db, school }) => {
    if (!(await isStillTheirs({ db, invitation: found }))) {
      return "ended" as const;
    }

    // One we can send a code to proves it that way when they join.
    if (
      ownId !== personId &&
      !(await isSamePerson({ db, isProven: holder !== null, ownId, personId }))
    ) {
      return "otherPerson" as const;
    }

    const person = foundRow(
      await db.query.schoolPeople.findFirst({
        where: { id: personId },
        with: {
          children: { where: { maySee: true }, with: { child: NAME_PARTS } },
          roles: { ...JOB_COLUMNS, where: liveRole(new Date()) },
        },
      }),
    );

    const isIn = adult?.places.some((place) => place.personId === personId) ?? false;

    const about = {
      isIn,
      needsLogin: adult === null && mailbox === null,
      school: { color: school.color, crestUrl: school.crestUrl, name: school.name },
    };

    return found.isUsed && !isIn
      ? { ...about, children: [], jobs: [], person: null }
      : {
          ...about,
          children: person.children.map(({ child, relation }) => ({
            name: getFirstName(child),
            relation,
          })),
          jobs: nameJobs(person.roles, school).get(personId) ?? [],
          person: getFullName(person),
        };
  });

  return typeof invitation === "object" && invitation
    ? { invitation, status: "ready" }
    : { status: invitation ?? "ended" };
}

async function takeInvitation({
  adult,
  db,
  invitation,
  isProven,
}: {
  adult: Adult;
  db: SchoolsDb;
  invitation: Invitation;
  isProven: boolean;
}): Promise<"ended" | "otherPerson" | "ready" | "used"> {
  const { keyId, personId, schoolId } = invitation;
  const now = new Date();

  if (!(await isStillTheirs({ db, invitation }))) {
    return "ended";
  }

  // Held first, so of two people with one code only one gets in.
  await db.execute(sql`SELECT 1 FROM school_keys WHERE id = ${keyId}::uuid FOR UPDATE`);

  const open = await db.$count(
    tables.schoolKeys,
    matching.schoolKeys({
      endsAt: { gt: now },
      id: keyId,
      stoppedAt: { isNull: true },
      usedAt: { isNull: true },
    }),
  );

  if (open === 0) {
    return "used";
  }

  const joined = await joinPerson({ adult, db, isProven, personId, schoolId });

  if (joined === "ready") {
    await db.update(tables.schoolKeys).set({ usedAt: now }).where(eq(tables.schoolKeys.id, keyId));
  }

  return joined;
}

/** Joins the invited person to their account: whoever is signed in, or the mailbox its email went to. */
export async function joinSchool(
  proof: InvitationProof,
  /** What was sent to the person's own phone or address, once it's asked for. */
  code: string | null = null,
): Promise<
  | Extract<HolderAnswer, { status: "codeGone" | "codeNeeded" | "codeWrong" }>
  | {
      /** What the school writes in. */
      language: string;
      schoolId: string;
      status: "ready";
    }
  | { status: NotOpen }
> {
  const opened = await openInvitation(proof);

  if (typeof opened === "string") {
    return { status: opened };
  }

  const { adult: owner, found } = opened;
  const { holderId, isUsed, keyId, mailbox, personId, schoolId } = found;

  const entered = owner
    ? { adult: owner, status: "entered" as const }
    : await enterMailbox({ code, invitation: found });

  if (entered.status !== "entered") {
    return entered;
  }

  const { adult } = entered;

  // The school wrote this very account's address on them, which is what a code would prove.
  const isWritten = await workInSchool(schoolId, ({ db }) =>
    isWrittenAsThem({ address: mailbox, db, personId }),
  );

  const holder: HolderAnswer =
    isWritten || isUsed
      ? { status: "notNeeded" }
      : // The one they typed was their account's.
        await checkHolder({ code: owner && code, holderId, keyId, personId, schoolId });

  if (holder.status !== "notNeeded" && holder.status !== "proven") {
    return holder;
  }

  const isProven = holder.status === "proven" || mailbox !== null;

  const done = await workInSchool(schoolId, async ({ db, school }) => ({
    language: findSchoolPlace(school).languages[0] ?? "en",
    taken: isUsed
      ? ("ready" as const)
      : await takeInvitation({ adult, db, invitation: found, isProven }),
  }));

  if (done?.taken !== "ready") {
    return { status: done?.taken ?? "notFound" };
  }

  await beginTrialOnEntry({ schoolId, userId: adult.userId });
  clearJoined(schoolId);

  if (owner) {
    await nameNewAccount({ personId, schoolId });
  }

  return { language: done.language, schoolId, status: "ready" };
}
