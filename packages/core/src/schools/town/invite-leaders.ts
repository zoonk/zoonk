import "server-only";
import { eq, matching, tables } from "@zoonk/db";
import { getBaseUrl } from "@zoonk/utils/origin";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { besideSchools } from "../access/in-schools";
import { changeSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { readAccount } from "../access/signed-in-adult";
import { giveLeader, leaderSchema } from "../invitations/invite-leader";
import { invitedSchema } from "../invitations/make-invitations";
import { type InvitedLeader, sendLeader } from "../invitations/send-leader";
import { schoolMarkSchema } from "../schools/school-mark";
import { holdTownOf } from "./hold-school";
import { wasEverIn } from "./leave-town";

/**
 * One school's principal, invited by its town's office. Only where nobody was ever in: one that lost the last person
 * who ran it has students and records, and our team says who runs it now. The school keeps who did.
 */
export const inviteTownLeader = defineSchoolChange({
  alsoChanges: ["people", "roles"],
  area: "schools",
  input: leaderSchema.extend({ schoolId: uuidSchema() }),
  name: "inviteTownLeader",
  output: z.object({
    invitation: invitedSchema,
    language: z.string(),
    school: schoolMarkSchema,
    /** This very code was emailed already. */
    wasEmailed: z.boolean(),
  }),
  run: async ({ db, mayUntil, now, school }, { email, name }) => {
    // Whoever is only in the office for a while gives nobody a role that lasts.
    if (!mayUntil(null)("change", "schools")) {
      return refuse("notYours");
    }

    // Who runs a town's office is our team's to say. A school that left the town meanwhile isn't its to run.
    if (school.kind !== "school" || (await holdTownOf(db, school.id)) !== school.parentId) {
      return refuse("notYours");
    }

    if (!school.isConfirmed) {
      return refuse("notConfirmed");
    }

    if (await besideSchools(db, (tx) => wasEverIn(tx, school.id))) {
      return refuse("isRun");
    }

    const made = await giveLeader({ db, leader: { email, name }, now, school });

    if (made.status === "isRun") {
      return refuse("isRun");
    }

    const emailed = await db.$count(
      tables.schoolKeys,
      matching.schoolKeys({
        emailedAt: { isNotNull: true },
        kind: "invitation",
        personId: made.personId,
        stoppedAt: { isNull: true },
      }),
    );

    // Whoever asked to get in has the town's answer.
    await besideSchools(db, (tx) =>
      tx
        .update(tables.schools)
        .set({ joinAskedAt: null, joinAskedById: null })
        .where(eq(tables.schools.id, school.id)),
    );

    return {
      after: { name: made.invitation.name, role: made.role },
      before: null,
      output: {
        invitation: made.invitation,
        language: made.language,
        school,
        wasEmailed: emailed > 0,
      },
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});

const MOST_AT_ONCE = 50;

export const townLeadersSchema = z
  .array(
    leaderSchema.extend({
      /** Somebody asked for the same email once more. A batch sent again emails only whoever has none. */
      isAgain: z.boolean().default(false),
      schoolId: uuidSchema(),
    }),
  )
  .min(1)
  .max(MOST_AT_ONCE);

/** Whoever a town invited. Only one that wasn't emailed has its code, to hand over. */
export type TownInvited = Pick<InvitedLeader, "name" | "school" | "sent"> & {
  paper: Pick<InvitedLeader, "code" | "scans"> | null;
};

function toTownInvited({ code, name, scans, school, sent }: InvitedLeader): TownInvited {
  return { name, paper: sent === "emailed" ? null : { code, scans }, school, sent };
}

/**
 * Invites who runs each school, one after another, and emails each their own. One that can't be is left out with why,
 * and the others are invited. Sent again, everyone keeps the same code, and whoever got it by email gets no other.
 */
export async function inviteTownLeaders(
  leaders: z.input<typeof townLeadersSchema>,
): Promise<SchoolAnswer<{ invited: TownInvited[]; skipped: string[] }>> {
  const invited: TownInvited[] = [];
  const skipped: string[] = [];
  const by = await readAccount();

  for (const { isAgain, ...leader } of leaders) {
    // oxlint-disable-next-line no-await-in-loop -- Each school is a change of its own, one at a time.
    const answer = await changeSchool(inviteTownLeader, leader);

    if (answer.status === "ready") {
      const { wasEmailed, ...made } = answer.data;
      const email = wasEmailed && !isAgain ? null : leader.email;
      // oxlint-disable-next-line no-await-in-loop -- An email follows its own school's save.
      const sent = await sendLeader({ app: getBaseUrl(), by, email, made });

      invited.push(toTownInvited(leader.email && !email ? { ...sent, sent: "emailed" } : sent));
    } else if (answer.status === "refused" || answer.status === "notFound") {
      skipped.push(leader.schoolId);
    } else {
      return answer;
    }
  }

  return { data: { invited, skipped }, status: "ready" };
}
