import "server-only";
import {
  type BrandDomain,
  type TransactionClient,
  and,
  found,
  isPrismaUniqueConstraintError,
  or,
  prisma,
  queryRows,
  sql,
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
  const [row] = await tx.orm.public.BrandDomain.where({ organizationId }).updateAll({
    removeOwedAt: new Date(),
    verifiedAt: null,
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
  const removed = await prisma.orm.public.BrandDomain.where({
    id: row.id,
    removeOwedAt: null,
  }).updateAndCount({ removeOwedAt: new Date(), verifiedAt: null });

  if (removed) {
    expireDomain(row);
  }

  await finishRemoval(row.id);
}

async function finishRemoval(id: string) {
  await prisma.transaction(
    async (tx) => {
      await queryRows(sql`SELECT id FROM brand_domains WHERE id=${id}::uuid FOR UPDATE`, {}, tx);

      const row = await tx.orm.public.BrandDomain.where((owed) =>
        and(owed.id.eq(id), owed.removeOwedAt.isNotNull()),
      ).first();

      if (!row) {
        return;
      }

      if (row.provedAt) {
        await detach(row.hostname);
      }

      await found(tx.orm.public.BrandDomain.where({ id }).deleteAll());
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
      prisma.orm.public.BrandDomain.where({
        id,
        provedAt: null,
        removeOwedAt: null,
      }).updateAndCount({ provedAt: now }),
    );

    if (proved.error) {
      if (isPrismaUniqueConstraintError(proved.error)) {
        return "taken";
      }

      throw proved.error;
    }

    if (!proved.data) {
      return "pending";
    }
  }

  const status = await prisma.transaction(
    async (tx) => {
      await queryRows(sql`SELECT id FROM brand_domains WHERE id=${id}::uuid FOR UPDATE`, {}, tx);
      const fresh = await tx.orm.public.BrandDomain.where({ id, removeOwedAt: null }).first();

      if (!fresh) {
        return "removed";
      }

      const provider = ours
        ? await inspectDomain(hostname, fresh.verifiedAt ? "check" : "add")
        : null;

      const live = provider?.live;

      if (live) {
        await found(
          tx.orm.public.BrandDomain.where({ id }).updateAll({
            failingSince: null,
            verifiedAt: fresh.verifiedAt ?? now,
          }),
        );

        return "live";
      }

      if (!fresh.verifiedAt) {
        return "pending";
      }

      const failingSince = fresh.failingSince ?? now;
      const suspend = now.getTime() - failingSince.getTime() >= GRACE;

      await found(
        tx.orm.public.BrandDomain.where({ id }).updateAll({
          failingSince,
          removeOwedAt: suspend ? now : null,
          verifiedAt: suspend ? null : fresh.verifiedAt,
        }),
      );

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
  const row = await prisma.orm.public.BrandDomain.where({ id })
    .include("organization", (organization) =>
      organization.select("id").include("brandSite", (brandSite) => brandSite.select("removedAt")),
    )
    .first();

  if (!row) {
    return "removed";
  }

  const now = new Date();
  const expired = !row.verifiedAt && now.getTime() - row.createdAt.getTime() > SETUP_TTL;

  if (
    row.removeOwedAt ||
    row.organization?.brandSite?.removedAt ||
    expired ||
    !(await findBrandSubscription({ organizationId: row.organizationId }))
  ) {
    await removeDomain(row);
    return "removed";
  }

  const after = new Date(now.getTime() - (row.verifiedAt ? CHECK_WINDOW : POLL_INTERVAL));

  const lease = await prisma.orm.public.BrandDomain.where((brandDomain) =>
    and(
      or(brandDomain.checkedAt.isNull(), brandDomain.checkedAt.lte(after)),
      brandDomain.id.eq(id),
      brandDomain.removeOwedAt.isNull(),
    ),
  ).updateAndCount({ checkedAt: now });

  if (!lease) {
    return "waiting";
  }

  return checkAddress(row, now);
}

export async function dueDomains() {
  const due = new Date(Date.now() - CHECK_WINDOW);

  return prisma.orm.public.BrandDomain.where((row) =>
    or(row.checkedAt.isNull(), row.checkedAt.lt(due), row.removeOwedAt.isNotNull()),
  )
    .select("id")
    .all();
}
