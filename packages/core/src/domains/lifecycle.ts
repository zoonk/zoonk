import "server-only";
import {
  type SiteDomain,
  type TransactionClient,
  db,
  eq,
  foundRow,
  isUniqueConstraintError,
  matching,
  sql,
  tables,
} from "@zoonk/db";
import { MS_PER_DAY, MS_PER_SECOND, MS_PER_WEEK } from "@zoonk/utils/date";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { hasTxt } from "../brands/pages/proofs";
import {
  type DomainOwner,
  expireDomain,
  getDomainApp,
  isDomainPaid,
  oweDomainNotice,
} from "./owner";
import { detach, inspectDomain } from "./vercel";

const GRACE = 2 * MS_PER_DAY;
/** Whoever just added a record presses again within seconds. */
const POLL_INTERVAL = 10 * MS_PER_SECOND;
const CHECK_WINDOW = MS_PER_DAY - POLL_INTERVAL;
const SETUP_TTL = MS_PER_WEEK;
const PROVIDER_TIMEOUT = 30_000;

export function domainProof(row: SiteDomain) {
  return {
    name: `_zoonk-challenge.${row.hostname}`,
    type: "TXT",
    value: `zoonk-verification=${row.challenge}`,
  };
}

/** In the write that takes a page from its owner. `finishDomain` then lets go of the address. */
export async function oweDomain(
  tx: TransactionClient,
  owner: DomainOwner,
): Promise<SiteDomain | null> {
  const [row] = await tx
    .update(tables.siteDomains)
    .set({ removeOwedAt: new Date(), verifiedAt: null })
    .where(matching.siteDomains(owner))
    .returning();

  return row ?? null;
}

export async function finishDomain(row: SiteDomain): Promise<void> {
  await expireDomain(row);
  await tryRemoval(row.id);
}

async function removeDomain(row: SiteDomain) {
  const isRemoved = await db.transaction(async (tx) => {
    const removed = await tx
      .update(tables.siteDomains)
      .set({ removeOwedAt: new Date(), verifiedAt: null })
      .where(matching.siteDomains({ id: row.id, removeOwedAt: { isNull: true } }));

    if (!removed.rowCount) {
      return false;
    }

    await oweDomainNotice(tx, row);
    return true;
  });

  if (isRemoved) {
    await expireDomain(row);
  }

  await finishRemoval(row.id);
}

async function finishRemoval(id: string) {
  await db.transaction(
    async (tx) => {
      await tx.execute(sql`SELECT id FROM site_domains WHERE id=${id}::uuid FOR UPDATE`);

      const row = await tx.query.siteDomains.findFirst({
        where: { id, removeOwedAt: { isNotNull: true } },
      });

      if (!row) {
        return;
      }

      if (row.provedAt) {
        await detach({ app: getDomainApp(row), hostname: row.hostname });
      }

      foundRow(
        await tx
          .delete(tables.siteDomains)
          .where(eq(tables.siteDomains.id, id))
          .returning({ id: tables.siteDomains.id }),
      );
    },
    { timeoutMs: PROVIDER_TIMEOUT },
  );
}

/**
 * For a person who just took the address down: it already stopped opening the site, so a provider
 * that doesn't answer leaves the rest to their next check or the daily sweep.
 */
async function tryRemoval(id: string) {
  const { error } = await safeAsync(() => finishRemoval(id));

  if (error) {
    logWarning("Somebody's own address couldn't be detached yet:", error);
  }
}

async function checkAddress(row: SiteDomain, now: Date) {
  const { id, hostname } = row;
  const ours = await hasTxt(domainProof(row));

  if (!ours && !row.provedAt) {
    return "proof";
  }

  if (!row.provedAt) {
    const proved = await safeAsync(() =>
      db
        .update(tables.siteDomains)
        .set({ provedAt: now })
        .where(
          matching.siteDomains({ id, provedAt: { isNull: true }, removeOwedAt: { isNull: true } }),
        ),
    );

    if (proved.error) {
      if (isUniqueConstraintError(proved.error)) {
        return "taken";
      }

      throw proved.error;
    }

    if (!proved.data.rowCount) {
      return "pending";
    }
  }

  const status = await db.transaction(
    async (tx) => {
      await tx.execute(sql`SELECT id FROM site_domains WHERE id=${id}::uuid FOR UPDATE`);

      const fresh = await tx.query.siteDomains.findFirst({
        where: { id, removeOwedAt: { isNull: true } },
      });

      if (!fresh) {
        return "removed";
      }

      const provider = ours
        ? await inspectDomain({
            app: getDomainApp(row),
            hostname,
            mode: fresh.verifiedAt ? "check" : "add",
          })
        : null;

      const live = provider?.live;

      if (live) {
        foundRow(
          await tx
            .update(tables.siteDomains)
            .set({ failingSince: null, verifiedAt: fresh.verifiedAt ?? now })
            .where(eq(tables.siteDomains.id, id))
            .returning({ id: tables.siteDomains.id }),
        );

        if (!fresh.verifiedAt) {
          await oweDomainNotice(tx, fresh);
        }

        return "live";
      }

      if (!fresh.verifiedAt) {
        // The first record is there, so the page has the next one to show.
        return row.provedAt ? "pending" : "proved";
      }

      const failingSince = fresh.failingSince ?? now;
      const suspend = now.getTime() - failingSince.getTime() >= GRACE;

      foundRow(
        await tx
          .update(tables.siteDomains)
          .set({
            failingSince,
            removeOwedAt: suspend ? now : null,
            verifiedAt: suspend ? null : fresh.verifiedAt,
          })
          .where(eq(tables.siteDomains.id, id))
          .returning({ id: tables.siteDomains.id }),
      );

      if (suspend) {
        await oweDomainNotice(tx, fresh);
      }

      return suspend ? "removed" : "failing";
    },
    { timeoutMs: PROVIDER_TIMEOUT },
  );

  if (status === "removed" || (status === "live" && !row.verifiedAt)) {
    await expireDomain(row);
  }

  if (status === "removed") {
    await finishRemoval(id);
  }

  return status;
}

export async function refreshDomain(id: string) {
  const row = await db.query.siteDomains.findFirst({
    where: { id },
    with: { organization: { columns: {}, with: { brandSite: { columns: { removedAt: true } } } } },
  });

  if (!row) {
    return "removed";
  }

  const now = new Date();
  const expired = !row.verifiedAt && now.getTime() - row.createdAt.getTime() > SETUP_TTL;

  if (
    row.removeOwedAt ||
    row.organization?.brandSite?.removedAt ||
    expired ||
    !(await isDomainPaid(row))
  ) {
    await removeDomain(row);
    return "removed";
  }

  const isSettled = row.verifiedAt && !row.failingSince;
  const after = new Date(now.getTime() - (isSettled ? CHECK_WINDOW : POLL_INTERVAL));

  const lease = await db
    .update(tables.siteDomains)
    .set({ checkedAt: now })
    .where(
      matching.siteDomains({
        OR: [{ checkedAt: { isNull: true } }, { checkedAt: { lte: after } }],
        id,
        removeOwedAt: { isNull: true },
      }),
    );

  if (!(lease.rowCount ?? 0)) {
    return "waiting";
  }

  return checkAddress(row, now);
}

export async function dueDomains() {
  const due = new Date(Date.now() - CHECK_WINDOW);

  return db.query.siteDomains.findMany({
    columns: { id: true },
    where: {
      OR: [
        { checkedAt: { isNull: true } },
        { checkedAt: { lt: due } },
        { removeOwedAt: { isNotNull: true } },
      ],
    },
  });
}
