import "server-only";
import { randomUUID } from "node:crypto";
import { type TransactionClient } from "@zoonk/db";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getAllowanceCacheTag } from "../cache/tags";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { getLearnerSession } from "../users/get-session";
import { claimUsageInTransaction } from "./_utils/claim-usage-in-transaction";
import { getEntitlementViewer } from "./_utils/entitlement-viewer";
import { findGuestHome, refundGuestSpend } from "./_utils/guest-spend-budget";
import { lockUsageForViewer } from "./_utils/usage-lock";
import { getUsagePeriodStarts } from "./_utils/usage-periods";
import { type UsageDecision } from "./contract";

type Refusal = Exclude<UsageDecision, { status: "allowed" }>;
type Admitted = { status: "allowed"; recordId: string };
type UploadClaim = Refusal | (Admitted & { recorded: boolean; expiresAt: Date | null });
type Reservation = Admitted & { recorded: boolean; expiresAt: Date };

async function uploadRefusal({
  decision,
  now,
  transaction,
  userId,
}: {
  decision: Refusal;
  now: Date;
  transaction: TransactionClient;
  userId: string;
}): Promise<Refusal> {
  if (decision.status === "limitReached" && decision.limit.resource === "upload") {
    const starts = getUsagePeriodStarts(now);
    const period = decision.limit.period;

    const first = await transaction.usageRecord.findFirst({
      orderBy: { expiresAt: "asc" },
      select: { expiresAt: true },
      where: {
        expiresAt: { gt: now },
        kind: "upload",
        releasedAt: null,
        userId,
        ...(period === "total" ? {} : { createdAt: { gte: starts[period] } }),
      },
    });

    if (first?.expiresAt) {
      const retryAfterSeconds = Math.ceil(
        (first.expiresAt.getTime() - now.getTime()) / MS_PER_SECOND,
      );

      return { retryAfterSeconds, status: "slowDown" };
    }
  }

  return decision;
}

async function admitUpload({
  targetId,
  expiresAt,
}: {
  targetId: string;
  expiresAt?: Date;
}): Promise<UploadClaim> {
  const viewer = await getEntitlementViewer();

  if (!viewer) {
    return { status: "unauthorized" };
  }

  const { userId } = viewer;

  const result = await writeLearnerChange<UploadClaim>({ userId }, async (transaction) => {
    await lockUsageForViewer({ transaction, userId });
    const now = new Date();

    const held = await transaction.usageRecord.findUnique({
      where: { userUsageTarget: { kind: "upload", targetId, userId } },
    });

    // A token signed by the preceding release already counted under the file's path.
    const legacy = held && !held.expiresAt && !expiresAt && !held.countedAt && !held.releasedAt;

    if (legacy || (held?.expiresAt && held.expiresAt > now && !held.releasedAt)) {
      if (expiresAt && held.expiresAt) {
        await transaction.usageRecord.update({
          data: { signings: (held.signings ?? 1) + 1 },
          where: { id: held.id },
        });

        return { expiresAt: held.expiresAt, recordId: held.id, recorded: false, status: "allowed" };
      }

      await transaction.usageRecord.update({
        data: { expiresAt: null, targetId: held.id },
        where: { id: held.id },
      });

      return { expiresAt: null, recordId: held.id, recorded: true, status: "allowed" };
    }

    if (held) {
      await transaction.usageRecord.update({ data: { targetId: held.id }, where: { id: held.id } });
    }

    const key = expiresAt ? targetId : randomUUID();

    const { decision, recordId } = await claimUsageInTransaction({
      expiresAt,
      generated: false,
      kind: "upload",
      now,
      targetId: key,
      transaction,
      viewer,
    });

    if (decision.status !== "allowed") {
      return unchanged(await uploadRefusal({ decision, now, transaction, userId }));
    }

    if (!recordId) {
      throw new Error("Missing upload admission");
    }

    return { expiresAt: expiresAt ?? null, recordId, recorded: true, status: "allowed" };
  });

  if (result.status === "allowed" && result.recorded) {
    revalidateCacheTags([getAllowanceCacheTag(userId)]);
  }

  return result;
}

export async function reserveUpload(input: {
  targetId: string;
  expiresAt: Date;
}): Promise<Reservation | Refusal> {
  const claim = await admitUpload(input);

  return claim.status === "allowed"
    ? { ...claim, expiresAt: claim.expiresAt ?? input.expiresAt }
    : claim;
}

export function claimUploadRead(input: { targetId: string }): Promise<Admitted | Refusal> {
  return admitUpload(input);
}

export async function releaseUploadInWrite({
  recordId,
  transaction,
  userId,
}: {
  recordId: string;
  transaction: TransactionClient;
  userId: string;
}) {
  return transaction.usageRecord.updateMany({
    data: { releasedAt: new Date() },
    where: {
      countedAt: null,
      expiresAt: null,
      id: recordId,
      kind: "upload",
      releasedAt: null,
      userId,
    },
  });
}

export async function releaseUpload(
  recordId: string,
  { signing = false }: { signing?: boolean } = {},
) {
  const session = await getLearnerSession();

  if (!session) {
    return;
  }

  const userId = session.user.id;

  await writeLearnerChange({ userId }, async (transaction) => {
    if (!signing) {
      const { count } = await releaseUploadInWrite({ recordId, transaction, userId });
      return count ? true : unchanged(false);
    }

    const where = {
      countedAt: null,
      expiresAt: { not: null },
      id: recordId,
      kind: "upload" as const,
      userId,
    };

    const hold = await transaction.usageRecord.findFirst({ where });

    if (!hold) {
      return unchanged(false);
    }

    if ((hold.signings ?? 1) > 1) {
      await transaction.usageRecord.update({
        data: { signings: { decrement: 1 } },
        where: { id: recordId },
      });

      return true;
    }

    await transaction.usageRecord.delete({ where: { id: recordId } });

    if (hold.guestSpendMicros) {
      await refundGuestSpend({
        costMicros: hold.guestSpendMicros,
        now: hold.createdAt,
        organizationId: session.site?.organizationId ?? (await findGuestHome(transaction, userId)),
        transaction,
      });
    }

    return true;
  });

  revalidateCacheTags([getAllowanceCacheTag(userId)]);
}
