import "server-only";
import { randomBytes } from "node:crypto";
import {
  type SiteDomain,
  type TransactionClient,
  db,
  isUniqueConstraintError,
  matching,
  tables,
} from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { z } from "zod";
import { customHostname } from "../brands/pages/address";
import { toRegistrableDomain } from "../library/products/registrable-domain";
import { domainProof } from "./lifecycle";
import { type DomainOwner, getDomainApp, isDomainPaid } from "./owner";
import { inspectDomain } from "./vercel";

const TOKEN_BYTES = 32;

export const domainNameSchema = z.string().transform(customHostname).pipe(z.string());

/** False when they don't subscribe, have an address already, or somebody proved this one is theirs. */
export async function addDomain(
  tx: TransactionClient,
  { hostname, owner }: { hostname: string; owner: DomainOwner },
): Promise<boolean> {
  const row = { organizationId: null, userId: null, ...owner };

  const [paid, existing] = await Promise.all([
    isDomainPaid(row, tx),
    tx.query.siteDomains.findFirst({
      columns: { id: true },
      where: { OR: [owner, { hostname, provedAt: { isNotNull: true } }] },
    }),
  ]);

  if (!paid || existing) {
    return false;
  }

  const challenge = randomBytes(TOKEN_BYTES).toString("base64url");
  await tx.insert(tables.siteDomains).values({ ...row, challenge, hostname });
  return true;
}

/** `addDomain` for an owner nothing locks: of two requests at once, one adds it. */
export async function addDomainOnce(input: { hostname: string; owner: DomainOwner }) {
  const { data, error } = await safeAsync(() => db.transaction((tx) => addDomain(tx, input)));

  if (error && !isUniqueConstraintError(error)) {
    throw error;
  }

  return data ?? false;
}

/** It stops opening the site here. `finishDomain` then lets go of it at the provider. */
export async function takeDomainDown(
  client: TransactionClient,
  { id, owner }: { id: string; owner: DomainOwner },
): Promise<SiteDomain | null> {
  const [row] = await client
    .update(tables.siteDomains)
    .set({ removeOwedAt: new Date(), verifiedAt: null })
    .where(matching.siteDomains({ id, ...owner, removeOwedAt: { isNull: true } }))
    .returning();

  return row ?? null;
}

export type DomainRecord = { name: string; type: string; value: string };

/** An owner's address as their settings show it, with the records it still needs. */
export async function describeDomain(owner: DomainOwner) {
  const row = await db.query.siteDomains.findFirst({ where: owner });

  if (!row) {
    return { status: "empty" as const };
  }

  const { hostname, id } = row;

  if (row.removeOwedAt) {
    return { hostname, id, status: "removing" as const };
  }

  const { data: provider } = row.provedAt
    ? await safeAsync(() => inspectDomain({ app: getDomainApp(row), hostname, mode: "show" }))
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
