import "server-only";
import { randomUUID } from "node:crypto";
import { type TransactionClient, prisma } from "@zoonk/db";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { toSlug } from "@zoonk/utils/string";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { countOnceToday } from "../../brands/_utils/daily-count";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getUserSessionCacheTag } from "../../cache/tags";
import { DASHBOARD_CLIENT } from "../../companies/company-caller";
import { writeTeamsHistory } from "../access/history";
import { everyCompanyDb, systemDb } from "../access/system-db";
import { type Account, readAccount } from "../joining/_utils/read-account";
import { openStay } from "../people/stays";
import { companyFactsSchema } from "./company-facts";
import { findReadLogo } from "./read-company-site";

/** Companies one account may open in a day. */
const MOST_COMPANIES = 5;
/** Opening the same one again this soon is one press that arrived twice. */
const SAME_PRESS_MS = 10 * MS_PER_MINUTE;
const MAX_ADDRESS = 40;
const MAX_DOMAIN = 253;
const MAX_NAME = 80;
const MAX_NEED = 500;

const newCompanySchema = companyFactsSchema.extend({
  /** The site we read for them, whose logo it takes. */
  domain: z.string().max(MAX_DOMAIN).nullable(),
  /** What their team needs, as they typed it before there was a company. Its first day starts from it. */
  need: z
    .string()
    .transform((words) => words.trim().slice(0, MAX_NEED) || null)
    .nullable(),
  /** A public page of theirs whose logo it takes instead. */
  pageId: uuidSchema().nullable(),
  personName: z.string().trim().min(1).max(MAX_NAME),
});

export type NewCompany = z.input<typeof newCompanySchema>;

export type OpenedCompany =
  | { address: string; status: "opened" }
  | { status: "invalid" | "limited" | "unauthorized" };

/** One at a time for each account, so two presses can't both find no company yet. */
async function lockAccount(tx: TransactionClient, userId: string): Promise<void> {
  await tx.$queryRaw`SELECT 1 FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
}

/** Letters an address bar shows as they are. A name written in others goes by its site's. */
function toAddress(name: string): string {
  return toSlug(name)
    .replaceAll(/[^a-z\d-]/gu, "")
    .slice(0, MAX_ADDRESS)
    .replaceAll(/^-+|-+$/gu, "");
}

export async function findAddress(
  tx: TransactionClient,
  { domain, name }: { domain: string | null; name: string },
): Promise<string> {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(51886, 0)::text`;
  const base = toAddress(name) || toAddress(domain?.split(".")[0] ?? "") || "company";

  const taken = await everyCompanyDb(tx).teamsCompany.findMany({
    select: { address: true },
    where: { address: { startsWith: base } },
  });

  const used = new Set(taken.map(({ address }) => address));

  if (!used.has(base)) {
    return base;
  }

  const next = Array.from({ length: used.size + 1 }, (_, index) => `${base}-${index + 2}`);
  return next.find((address) => !used.has(address)) ?? `${base}-${randomUUID()}`;
}

/** The one they opened a moment ago, when the same press arrives twice. */
async function findJustOpened(
  tx: TransactionClient,
  { name, userId }: { name: string; userId: string },
): Promise<string | null> {
  const owned = await everyCompanyDb(tx).teamsPerson.findMany({
    include: { company: { select: { address: true, createdAt: true } } },
    where: { leftOn: null, role: "owns", userId },
  });

  const recent = owned.filter(
    ({ company }) => Date.now() - company.createdAt.getTime() < SAME_PRESS_MS,
  );

  const same = await tx.organization.findFirst({
    select: { id: true },
    where: { id: { in: recent.map(({ organizationId }) => organizationId) }, name },
  });

  return recent.find(({ organizationId }) => organizationId === same?.id)?.company.address ?? null;
}

async function findPageLogo(
  tx: TransactionClient,
  { pageId, userId }: { pageId: string; userId: string },
): Promise<string | null> {
  const page = await tx.organization.findFirst({
    select: { logo: true },
    where: { id: pageId, members: { some: { role: { in: ["owner", "admin"] }, userId } } },
  });

  return page?.logo ?? null;
}

async function open(
  tx: TransactionClient,
  {
    account,
    facts,
    readLogo,
  }: { account: Account; facts: z.output<typeof newCompanySchema>; readLogo: string | null },
): Promise<OpenedCompany> {
  const { id: userId } = account;
  await lockAccount(tx, userId);

  const { domain, name, need, pageId, personName, ...company } = facts;
  const justOpened = await findJustOpened(tx, { name, userId });

  if (justOpened) {
    return { address: justOpened, status: "opened" };
  }

  if (!(await countOnceToday(tx, { key: `teams-companies:${userId}`, limit: MOST_COMPANIES }))) {
    return { status: "limited" };
  }

  const now = new Date();
  const organizationId = randomUUID();
  const address = await findAddress(tx, { domain, name });
  const logo = pageId ? await findPageLogo(tx, { pageId, userId }) : readLogo;

  await tx.organization.create({
    data: { id: organizationId, kind: "teams", logo, name, slug: `teams-${organizationId}` },
  });

  const db = systemDb(tx, organizationId);

  await db.teamsCompany.create({ data: { ...company, address, emailDomain: account.workDomain } });

  const owner = await db.teamsPerson.create({
    data: {
      approvedAt: now,
      email: account.workDomain ? account.email : null,
      language: company.languages[0],
      name: personName,
      role: "owns",
      userId,
    },
  });

  await openStay(tx, { now, organizationId, personId: owner.id });

  await writeTeamsHistory(tx, {
    actor: {
      clientId: DASHBOARD_CLIENT,
      leads: [],
      name: personName,
      organizationId,
      personId: owner.id,
      role: "owns",
      seesNames: true,
      userId,
    },
    entry: { after: { name, need }, before: null, what: "openCompany" },
  });

  return { address, status: "opened" };
}

/** Opens a company with whoever asks as its owner. The same press twice opens one. */
export async function openCompany(sent: NewCompany): Promise<OpenedCompany> {
  const account = await readAccount();

  if (!account) {
    return { status: "unauthorized" };
  }

  const { data: facts } = newCompanySchema.safeParse(sent);

  if (!facts) {
    return { status: "invalid" };
  }

  const readLogo = facts.domain
    ? await findReadLogo({ domain: facts.domain, userId: account.id })
    : null;

  const opened = await prisma.$transaction((tx) => open(tx, { account, facts, readLogo }));
  revalidateCacheTags([getUserSessionCacheTag(account.id)]);
  return opened;
}
