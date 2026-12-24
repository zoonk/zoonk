import "server-only";
import { randomBytes } from "node:crypto";
import { type TransactionClient, and, found, or, prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { cacheTag } from "next/cache";
import { z } from "zod";
import { brandTeamTag } from "../../cache/tags";
import { toRegistrableDomain } from "../../library/products/registrable-domain";
import { getBrandActor } from "../_utils/brand-actor";
import { defineBrandAction } from "../approvals/define-brand-action";
import { customHostname } from "../pages/address";
import { DASHBOARD_PATHS } from "../sites/dashboard-paths";
import { findBrandSubscription } from "../sites/subscription";
import { withTeamLocked } from "../team/lock-team";
import { domainProof, expireDomain, refreshDomain, tryRemoval } from "./lifecycle";
import { inspectDomain } from "./vercel";

const TOKEN_BYTES = 32;
const gone = { problem: "gone", status: "refused" } as const;
const name = z.string().transform(customHostname).pipe(z.string());

async function canConnect({
  db = prisma,
  organizationId,
  hostname,
}: {
  db?: TransactionClient;
  organizationId: string;
  hostname: string;
}) {
  const [subscription, existing] = await Promise.all([
    findBrandSubscription({ db, organizationId }),
    db.orm.public.BrandDomain.where((row) =>
      or(
        row.organizationId.eq(organizationId),
        and(row.hostname.eq(hostname), row.provedAt.isNotNull()),
      ),
    ).first(),
  ]);

  return subscription && !existing;
}

export const connectDomain = defineBrandAction({
  input: z.strictObject({ hostname: name }),
  async read({ organizationId }, { hostname }) {
    return (await canConnect({ hostname, organizationId }))
      ? { details: { hostname }, status: "ready" }
      : gone;
  },
  returnPath: DASHBOARD_PATHS.domain,
  role: "owner",
  run: ({ organizationId }, { hostname }) =>
    withTeamLocked(organizationId, async (tx) => {
      if (!(await canConnect({ db: tx, hostname, organizationId }))) {
        return gone;
      }

      await tx.orm.public.BrandDomain.create({
        challenge: randomBytes(TOKEN_BYTES).toString("base64url"),
        hostname,
        organizationId,
      });

      return { status: "done" };
    }),
});

export const disconnectDomain = defineBrandAction({
  input: z.strictObject({ id: uuidSchema() }),
  async read({ organizationId }, { id }) {
    const row = await prisma.orm.public.BrandDomain.where({
      id,
      organizationId,
      removeOwedAt: null,
    }).first();

    return row ? { details: { hostname: row.hostname }, status: "ready" } : gone;
  },
  returnPath: DASHBOARD_PATHS.domain,
  role: "owner",
  async run({ organizationId }, { id }) {
    const row = await withTeamLocked(organizationId, async (tx) => {
      const current = await tx.orm.public.BrandDomain.where({
        id,
        organizationId,
        removeOwedAt: null,
      }).first();

      if (!current) {
        return null;
      }

      return found(
        tx.orm.public.BrandDomain.where({ id }).updateAll({
          removeOwedAt: new Date(),
          verifiedAt: null,
        }),
      );
    });

    if (!row) {
      return gone;
    }

    expireDomain(row);
    await tryRemoval(id);
    return { status: "done" };
  },
});

export type DomainRecord = { name: string; type: string; value: string };

export async function getBrandDomain(organizationId?: string) {
  "use cache: private";

  const actor = await getBrandActor({ organizationId, role: "owner" });

  if (actor.status !== "ready") {
    return actor;
  }

  cacheTag(brandTeamTag(actor.organizationId));

  const row = await prisma.orm.public.BrandDomain.where({
    organizationId: actor.organizationId,
  }).first();

  if (!row) {
    return { status: "empty" as const };
  }

  const { hostname, id } = row;

  if (row.removeOwedAt) {
    return { hostname, id, status: "removing" as const };
  }

  const { data: provider } = row.provedAt
    ? await safeAsync(() => inspectDomain(hostname, "show"))
    : { data: null };

  const records: DomainRecord[] = [domainProof(row), ...(provider?.records ?? [])];

  return {
    failingSince: row.failingSince,
    hostname,
    id,
    /** Where its records are added: the domain the address is part of. */
    managedAt: toRegistrableDomain(hostname) ?? hostname,
    records,
    recordsMissing: row.provedAt !== null && !provider,
    status: "ready" as const,
    verifiedAt: row.verifiedAt,
  };
}

export async function checkBrandDomain(organizationId?: string) {
  const actor = await getBrandActor({ organizationId, role: "owner" });

  if (actor.status !== "ready") {
    return actor;
  }

  const domain = await prisma.orm.public.BrandDomain.where({
    organizationId: actor.organizationId,
  }).first();

  return { status: domain ? await refreshDomain(domain.id) : "empty" };
}
