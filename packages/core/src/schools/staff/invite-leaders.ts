import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { db, matching, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { type StaffSessionRefusal } from "../../staff/_utils/staff-session";
import { approveStaffWrite } from "../../staff/staff-write-approval";
import { type StaffWriteHold } from "../../staff/staff-write-hold";
import { getSchoolTag } from "../access/school-tags";
import { workInSchool } from "../access/work-in-school";
import { writeSchoolHistory } from "../history/write-history";
import { giveLeader, leaderSchema } from "../invitations/invite-leader";
import { type InvitedLeader, type MadeLeader, sendLeader } from "../invitations/send-leader";
import { getSchoolsApp } from "../schools-app";

const MOST_AT_ONCE = 400;
const OUR_TEAM = { email: "", name: "Zoonk" };

const inviteLeadersSchema = z
  .array(leaderSchema.extend({ schoolId: uuidSchema() }))
  .min(1)
  .max(MOST_AT_ONCE);

type Leader = z.output<typeof inviteLeadersSchema>[number];

export type InviteLeadersResult =
  | StaffSessionRefusal
  | StaffWriteHold
  | { status: "invalid" }
  /** `skipped` are places somebody already runs, who invites the rest, and ones that are gone. */
  | { invited: InvitedLeader[]; skipped: string[]; status: "invited" };

/** Null where somebody already runs it: they invite the rest, and we don't add ourselves a way in. */
async function makeLeader(leader: Leader): Promise<MadeLeader | null> {
  return workInSchool(leader.schoolId, async ({ db: client, school }) => {
    const made = await giveLeader({ db: client, leader, now: new Date(), school });

    if (made.status !== "ready") {
      return null;
    }

    const { invitation, language, personId, role } = made;

    await writeSchoolHistory({
      db: client,
      entry: {
        action: "change",
        actor: { name: "Zoonk", personId: null, role: "" },
        after: { name: invitation.name, role },
        area: "roles",
        before: null,
        capability: "inviteSchoolLeaders",
        target: {
          classId: null,
          classSubjectId: null,
          forEnrollmentIds: [],
          forGradeKey: null,
          id: personId,
          message: null,
          ownerId: null,
          personId,
          schoolId: school.id,
          thereIds: null,
        },
      },
    });

    return { invitation, language, school };
  });
}

/**
 * Our team gives a school's principal, or a town's office, their first role and its invitation: the same kind
 * a school makes for its own staff. It takes a passkey, since whoever holds it can open the school.
 */
export async function inviteSchoolLeaders({
  approval,
  sent,
}: {
  approval?: PasskeyAssertion;
  sent: unknown;
}): Promise<InviteLeadersResult> {
  const parsed = inviteLeadersSchema.safeParse(sent);

  const gate = await approveStaffWrite({
    approval,
    write: { kind: "inviteSchoolLeaders", people: JSON.stringify(parsed.data ?? null) },
  });

  if (gate.status !== "ready") {
    return gate;
  }

  if (!parsed.success) {
    return { status: "invalid" };
  }

  const invited: InvitedLeader[] = [];
  const skipped: string[] = [];

  for (const leader of parsed.data) {
    // oxlint-disable-next-line no-await-in-loop -- Each school is a transaction of its own, one at a time.
    const made = await makeLeader(leader);

    if (made) {
      const { email } = leader;
      // oxlint-disable-next-line no-await-in-loop -- An email follows its own school's save.
      invited.push(await sendLeader({ app: getSchoolsApp(), by: OUR_TEAM, email, made }));
    } else {
      skipped.push(leader.schoolId);
    }
  }

  const schoolIds = invited.map(({ school }) => school.id);

  // Whoever asked to get in has our answer.
  await db
    .update(tables.schools)
    .set({ joinAskedAt: null, joinAskedById: null })
    .where(matching.schools({ id: { in: [...schoolIds] } }));

  revalidateCacheTags(
    schoolIds.flatMap((schoolId) => [
      getSchoolTag({ area: "people", schoolId }),
      getSchoolTag({ area: "roles", schoolId }),
    ]),
  );

  return { invited, skipped, status: "invited" };
}
