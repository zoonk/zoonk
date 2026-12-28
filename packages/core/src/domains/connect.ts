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
import { hasTxt } from "../brands/pages/proofs";
import { toRegistrableDomain } from "../library/products/registrable-domain";
import { domainProof } from "./lifecycle";
import { type DomainOwner, getDomainApp, isDomainPaid, oweDomainNotice } from "./owner";
import { inspectDomain } from "./vercel";

const TOKEN_BYTES = 32;

export const domainNameSchema = z.string().transform(customHostname).pipe(z.string());

/** `taken`: somebody proved it's theirs. `full`: they have one already. */
type AddedDomain = "added" | "full" | "taken" | "unpaid";

export async function addDomain(
  tx: TransactionClient,
  { hostname, owner }: { hostname: string; owner: DomainOwner },
): Promise<AddedDomain> {
  const row = { organizationId: null, userId: null, ...owner };

  const [isPaid, own, proved] = await Promise.all([
    isDomainPaid(row, tx),
    tx.query.siteDomains.findFirst({ columns: { id: true }, where: owner }),
    tx.query.siteDomains.findFirst({
      columns: { id: true },
      where: { hostname, provedAt: { isNotNull: true } },
    }),
  ]);

  if (!isPaid || own || proved) {
    return (!isPaid && "unpaid") || (own ? "full" : "taken");
  }

  const challenge = randomBytes(TOKEN_BYTES).toString("base64url");
  await tx.insert(tables.siteDomains).values({ ...row, challenge, hostname });
  return "added";
}

/** `addDomain` for an owner nothing locks: of two requests at once, one adds it. */
export async function addDomainOnce(input: {
  hostname: string;
  owner: DomainOwner;
}): Promise<AddedDomain> {
  const { data, error } = await safeAsync(() => db.transaction((tx) => addDomain(tx, input)));

  if (error && !isUniqueConstraintError(error)) {
    throw error;
  }

  return data ?? "full";
}

/** It stops opening the site here. `finishDomain` then lets go of it at the provider. */
export async function takeDomainDown(
  tx: TransactionClient,
  { id, owner }: { id: string; owner: DomainOwner },
): Promise<SiteDomain | null> {
  const [row] = await tx
    .update(tables.siteDomains)
    .set({ removeOwedAt: new Date(), verifiedAt: null })
    .where(matching.siteDomains({ id, ...owner, removeOwedAt: { isNull: true } }))
    .returning();

  if (row) {
    await oweDomainNotice(tx, row);
  }

  return row ?? null;
}

/** One record to add where the domain is managed. `isDone`: it's there and says what it should. */
export type DomainRecord = { isDone: boolean; name: string; type: string; value: string };

/** `failing`: it opened the page until its records went missing, and still does for two days. */
export type DomainState = "failing" | "live" | "removing" | "waiting";

export type OwnDomain = {
  hostname: string;
  id: string;
  /** Where its records are added: the domain the address is part of. */
  managedAt: string;
  /** In the order they're added. The ones after the first are known only once it's there. */
  records: DomainRecord[];
  /** More are needed, and they couldn't be read this time. */
  recordsMissing: boolean;
  state: DomainState;
};

function toState({ failingSince, removeOwedAt, verifiedAt }: SiteDomain): DomainState {
  if (removeOwedAt) {
    return "removing";
  }

  if (!verifiedAt) {
    return "waiting";
  }

  return failingSince ? "failing" : "live";
}

/** An owner's address as their settings show it. Null when they have none. */
export async function describeDomain(owner: DomainOwner): Promise<OwnDomain | null> {
  const row = await db.query.siteDomains.findFirst({ where: owner });

  if (!row) {
    return null;
  }

  const { hostname, id } = row;
  const state = toState(row);
  const isAsked = row.provedAt !== null && state !== "removing";

  const proof = domainProof(row);

  const [{ data: provider }, isProved] = await Promise.all([
    isAsked
      ? safeAsync(() => inspectDomain({ app: getDomainApp(row), hostname, mode: "show" }))
      : { data: null },
    // It was there once, and may be the one that went missing.
    state === "failing"
      ? safeAsync(() => hasTxt(proof)).then(({ data }) => data ?? true)
      : row.provedAt !== null,
  ]);

  return {
    hostname,
    id,
    managedAt: toRegistrableDomain(hostname) ?? hostname,
    records:
      state === "removing" ? [] : [{ ...proof, isDone: isProved }, ...(provider?.records ?? [])],
    recordsMissing: isAsked && !provider,
    state,
  };
}
