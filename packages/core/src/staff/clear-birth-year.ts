import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { db, matching, tables } from "@zoonk/db";
import { lockLearner } from "@zoonk/db/learner-writes";
import { logInfo } from "@zoonk/utils/logger";
import { isUuid } from "@zoonk/utils/uuid";
import { getRepairActor } from "./_utils/repair-actor";
import { approveStaffWrite } from "./staff-write-approval";
import { type StaffWriteHold } from "./staff-write-hold";

const EVENT = "staff.birth-year-repair";

type NothingToClear = {
  /** `published`: the year they gave let them publish, so there's no mistake to undo. */
  status: "notFound" | "notGiven" | "published";
};

export type ClearBirthYearResult =
  | NothingToClear
  | StaffWriteHold
  | { status: "done" | "forbidden" | "unauthorized" };

export type BirthYearRepair =
  | NothingToClear
  | { status: "cleared" | "forbidden" | "missingScope" | "preview" | "unauthorized" };

/**
 * Someone's first answer about their age stands, so a mistyped year would keep them from publishing
 * until staff clear it. They're asked again the next time they publish.
 */
async function clearBirthYear({
  apply,
  userId,
}: {
  apply: boolean;
  userId: string;
}): Promise<NothingToClear | { status: "cleared" | "preview" }> {
  if (!isUuid(userId)) {
    return { status: "notFound" };
  }

  return db.transaction(async (tx) => {
    await lockLearner(tx, { userId });

    const user = await tx.query.users.findFirst({
      columns: { id: true },
      where: { id: userId },
      with: { profile: { columns: { adultOn: true, publishedAt: true } } },
    });

    if (!user) {
      return { status: "notFound" };
    }

    if (!user.profile?.adultOn) {
      return { status: "notGiven" };
    }

    if (user.profile.publishedAt) {
      return { status: "published" };
    }

    if (!apply) {
      return { status: "preview" };
    }

    await tx.update(tables.profiles).set({ adultOn: null }).where(matching.profiles({ userId }));
    return { status: "cleared" };
  });
}

/** For Admin, with a passkey. Kept in the same history as the staff CLI's repair. */
export async function clearBirthYearForAdmin({
  approval,
  userId,
}: {
  approval?: PasskeyAssertion;
  userId: string;
}): Promise<ClearBirthYearResult> {
  const gate = await approveStaffWrite({ approval, write: { kind: "clearBirthYear", userId } });

  if (gate.status !== "ready") {
    return gate;
  }

  const { status } = await clearBirthYear({ apply: true, userId });

  logInfo(JSON.stringify({ actorUserId: gate.userId, event: EVENT, status, targetUserId: userId }));

  return { status: status === "cleared" || status === "preview" ? "done" : status };
}

/** For the staff CLI: previews with a read login, clears with the repair scope. */
export async function repairBirthYear({
  apply,
  userId,
}: {
  apply: boolean;
  userId: string;
}): Promise<BirthYearRepair> {
  const { actor, audit } = await getRepairActor({
    apply,
    event: EVENT,
    target: { targetUserId: userId },
  });

  if (actor.status !== "ready") {
    audit({ status: actor.status });
    return { status: actor.status };
  }

  const result = await clearBirthYear({ apply, userId });
  audit(result);
  return result;
}
