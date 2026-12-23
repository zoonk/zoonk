import "server-only";
import {
  type BrandDomain,
  type TransactionClient,
  isPrismaUniqueConstraintError,
  prisma,
} from "@zoonk/db";
import { MS_PER_DAY, MS_PER_MINUTE, MS_PER_WEEK } from "@zoonk/utils/date";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { siteTag } from "../../cache/tags";
import { hasTxt } from "../pages/proofs";
import { siteHostTag } from "../sites/get-site";
import { findBrandSubscription } from "../sites/subscription";
import { detach, inspectDomain } from "./vercel";

const GRACE = 2 * MS_PER_DAY;
const POLL_INTERVAL = 2 * MS_PER_MINUTE;
const CHECK_WINDOW = MS_PER_DAY - POLL_INTERVAL;
const SETUP_TTL = MS_PER_WEEK;
const PROVIDER_TIMEOUT = 30_000;

export function domainProof(row: BrandDomain) {
  return {
    name: `_zoonk-challenge.${row.hostname}`,
    type: "TXT",
    value: `zoonk-verification=${row.challenge}`,
  };
}

/** In the write that takes a page from its company. `finishDomain` then lets go of the address. */
export async function oweDomain(
  tx: TransactionClient,
  organizationId: string,
): Promise<BrandDomain | null> {
  const [row] = await tx.brandDomain.updateManyAndReturn({
    data: { removeOwedAt: new Date(), verifiedAt: null },
    where: { organizationId },
  });

  return row ?? null;
}

export async function finishDomain(row: BrandDomain): Promise<void> {
  expireDomain(row);
  await tryRemoval(row.id);
}

export function expireDomain(row: BrandDomain) {
  revalidateCourseContent([siteTag(row.organizationId), siteHostTag(row.hostname)]);
}

async function removeDomain(row: BrandDomain) {
  const removed = await prisma.brandDomain.updateMany({
    data: { removeOwedAt: new Date(), verifiedAt: null },
    where: { id: row.id, removeOwedAt: null },
  });

  if (removed.count) {
    expireDomain(row);
  }

  await finishRemoval(row.id);
}

async function finishRemoval(id: string) {
  await prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT id FROM brand_domains WHERE id=${id}::uuid FOR UPDATE`;
      const row = await tx.brandDomain.findUnique({ where: { id, removeOwedAt: { not: null } } });

      if (!row) {
        return;
      }

      if (row.provedAt) {
        await detach(row.hostname);
      }

      await tx.brandDomain.delete({ where: { id } });
    },
    { timeout: PROVIDER_TIMEOUT },
  );
}

/**
 * For a person who just took the address down: it already stopped opening the site, so a provider
 * that doesn't answer leaves the rest to their next check or the daily sweep.
 */
export async function tryRemoval(id: string) {
  const { error } = await safeAsync(() => finishRemoval(id));

  if (error) {
    logWarning("A company's own address couldn't be detached yet:", error);
  }
}

async function checkAddress(row: BrandDomain, now: Date) {
  const { id, hostname } = row;
  const ours = await hasTxt(domainProof(row));

  if (!ours && !row.provedAt) {
    return "proof";
  }

  if (!row.provedAt) {
    const proved = await safeAsync(() =>
      prisma.brandDomain.updateMany({
        data: { provedAt: now },
        where: { id, provedAt: null, removeOwedAt: null },
      }),
    );

    if (proved.error) {
      if (isPrismaUniqueConstraintError(proved.error)) {
        return "taken";
      }

      throw proved.error;
    }

    if (!proved.data.count) {
      return "pending";
    }
  }

  const status = await prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT id FROM brand_domains WHERE id=${id}::uuid FOR UPDATE`;
      const fresh = await tx.brandDomain.findUnique({ where: { id, removeOwedAt: null } });

      if (!fresh) {
        return "removed";
      }

      const provider = ours
        ? await inspectDomain(hostname, fresh.verifiedAt ? "check" : "add")
        : null;

      const live = provider?.live;

      if (live) {
        await tx.brandDomain.update({
          data: { failingSince: null, verifiedAt: fresh.verifiedAt ?? now },
          where: { id },
        });

        return "live";
      }

      if (!fresh.verifiedAt) {
        return "pending";
      }

      const failingSince = fresh.failingSince ?? now;
      const suspend = now.getTime() - failingSince.getTime() >= GRACE;

      await tx.brandDomain.update({
        data: {
          failingSince,
          removeOwedAt: suspend ? now : null,
          verifiedAt: suspend ? null : fresh.verifiedAt,
        },
        where: { id },
      });

      return suspend ? "removed" : "failing";
    },
    { timeout: PROVIDER_TIMEOUT },
  );

  if (status === "removed" || (status === "live" && !row.verifiedAt)) {
    expireDomain(row);
  }

  if (status === "removed") {
    await finishRemoval(id);
  }

  return status;
}

export async function refreshDomain(id: string) {
  const row = await prisma.brandDomain.findUnique({
    include: { organization: { select: { brandSite: { select: { removedAt: true } } } } },
    where: { id },
  });

  if (!row) {
    return "removed";
  }

  const now = new Date();
  const expired = !row.verifiedAt && now.getTime() - row.createdAt.getTime() > SETUP_TTL;

  if (
    row.removeOwedAt ||
    row.organization.brandSite?.removedAt ||
    expired ||
    !(await findBrandSubscription({ organizationId: row.organizationId }))
  ) {
    await removeDomain(row);
    return "removed";
  }

  const after = new Date(now.getTime() - (row.verifiedAt ? CHECK_WINDOW : POLL_INTERVAL));

  const lease = await prisma.brandDomain.updateMany({
    data: { checkedAt: now },
    where: { OR: [{ checkedAt: null }, { checkedAt: { lte: after } }], id, removeOwedAt: null },
  });

  if (!lease.count) {
    return "waiting";
  }

  return checkAddress(row, now);
}

export async function dueDomains() {
  const due = new Date(Date.now() - CHECK_WINDOW);

  return prisma.brandDomain.findMany({
    select: { id: true },
    where: {
      OR: [{ checkedAt: null }, { checkedAt: { lt: due } }, { removeOwedAt: { not: null } }],
    },
  });
}
