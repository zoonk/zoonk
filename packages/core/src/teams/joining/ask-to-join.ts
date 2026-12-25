import "server-only";
import { type TransactionClient, db, foundRow, matching, tables } from "@zoonk/db";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { dropNullCharacters } from "@zoonk/utils/string";
import { io } from "next/cache";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getUserSessionCacheTag } from "../../cache/tags";
import { writeZoonkHistory } from "../access/history";
import { getTeamsTag } from "../access/run-teams-capability";
import { everyCompanyDb, systemDb } from "../access/system-db";
import { oweMessages } from "../messages/owe-message";
import { openClosed } from "../money/_utils/teams-bill-settings";
import { lockCompany } from "../people/_utils/lock-company";
import { findWhoCanAct } from "../people/_utils/owners";
import { readToday } from "../people/_utils/read-today";
import { becomeOwner } from "../people/become-owner";
import { letGoneGo } from "../people/keep-owned";
import { type OpenedStay, openStay } from "../people/stays";
import { countEarlier } from "../work/count-earlier";
import { findByDomain } from "./_utils/find-by-domain";
import { findWhoAnswers } from "./_utils/people-who-answer";
import { type Account, readAccount } from "./_utils/read-account";
import { digestToken } from "./tokens";

const MAX_NAME = 80;

const ASKED_TODAY = "joining";

/**
 * `in`: they work there now. `waits`: somebody has to say yes, or a day or a plan has to come. `ended`: the link
 * did, or it brought everybody it was for.
 */
export type Joined =
  | { address: string; status: "in" }
  | { status: "ended" | "nameNeeded" | "unauthorized" | "waits" };

type Asking = {
  account: Account;
  groupId?: string | null;
  linkId?: string | null;
  locale: SupportedLocale;
  maxPeople?: number | null;
  name: string;
  now: Date;
  organizationId: string;
};

async function toJoined(
  tx: TransactionClient,
  { opened, organizationId }: { opened: OpenedStay; organizationId: string },
): Promise<Joined> {
  const { address } = foundRow(
    await systemDb(tx, organizationId).query.teamsCompanies.findFirst({
      columns: { address: true },
    }),
  );

  return opened === "opened" ? { address, status: "in" } : { status: "waits" };
}

/** They get in without a yes: the company named them itself. */
async function findListed(
  tx: TransactionClient,
  { account, now, organizationId }: Pick<Asking, "account" | "now" | "organizationId">,
) {
  const client = systemDb(tx, organizationId);

  const mine = await client.query.teamsPeople.findFirst({
    where: { leftOn: { isNull: true }, userId: account.id },
  });

  if (mine || !account.isEmailProven) {
    return mine;
  }

  const [listed] = await client
    .update(tables.teamsPeople)
    .set({ userId: account.id })
    .where(
      matching.teamsPeople({
        approvedAt: { isNotNull: true },
        email: account.email,
        leftOn: { isNull: true },
        userId: { isNull: true },
      }),
    )
    .returning();

  if (!listed) {
    return null;
  }

  await countEarlier(tx, { now, organizationId, personId: listed.id, userId: account.id });
  return listed;
}

async function join(
  tx: TransactionClient,
  {
    account,
    groupId = null,
    linkId = null,
    locale,
    maxPeople = null,
    name,
    now,
    organizationId,
  }: Asking,
): Promise<Joined> {
  await lockCompany(tx, organizationId);

  const client = systemDb(tx, organizationId);
  const listed = await findListed(tx, { account, now, organizationId });

  if (listed) {
    const opened = await openStay(tx, { now, organizationId, personId: listed.id });
    return toJoined(tx, { opened, organizationId });
  }

  const brought = linkId
    ? await client.$count(
        tables.teamsPeople,
        matching.teamsPeople({ leftOn: { isNull: true }, linkId }),
      )
    : 0;

  if (maxPeople !== null && brought >= maxPeople) {
    return { status: "ended" };
  }

  const given = dropNullCharacters(name).trim().slice(0, MAX_NAME);

  if (!given) {
    return { status: "nameNeeded" };
  }

  // The company never sees the address of an account somebody made themselves.
  const person = foundRow(
    await client
      .insert(tables.teamsPeople)
      .values({ language: locale, linkId, name: given, userId: account.id })
      .returning(),
  );

  if (groupId) {
    const { today } = await readToday(client, now);

    await client
      .insert(tables.teamsGroupPeople)
      .values({ groupId, joinedOn: today, personId: person.id });
  }

  await oweMessages(tx, {
    about: ASKED_TODAY,
    kind: "asked",
    personIds: await findWhoAnswers(client, groupId),
  });

  return { status: "waits" };
}

function changed(organizationId: string, account: Account) {
  revalidateCacheTags([getTeamsTag(organizationId), getUserSessionCacheTag(account.id)]);
}

async function findLink(token: string, now: Date) {
  return everyCompanyDb(db)
    .query.teamsLinks.findFirst({
      where: {
        company: { closedAt: { isNull: true } },
        digest: digestToken(token),
        endsAt: { gt: now },
        kind: "join",
        stoppedAt: { isNull: true },
      },
      with: { company: { columns: { color: true } } },
    })
    .then((row) => row ?? null);
}

/** All a stranger with a link learns: whose it is. Null once it ended, like one that never was. */
export async function readJoinLink(
  token: string,
): Promise<{ company: { color: string | null; logo: string | null; name: string } } | null> {
  await io();
  const link = await findLink(token, new Date());

  const organization =
    link &&
    (await db.query.organizations.findFirst({
      columns: { logo: true, name: true },
      where: { id: link.organizationId },
    }));

  return organization ? { company: { color: link.company.color, ...organization } } : null;
}

/** Nothing of the company opens before somebody says yes. */
export async function joinWithLink({
  locale,
  name,
  token,
}: {
  locale: SupportedLocale;
  name: string;
  token: string;
}): Promise<Joined> {
  const [account, link] = await Promise.all([readAccount(), findLink(token, new Date())]);

  if (!account) {
    return { status: "unauthorized" };
  }

  if (!link) {
    return { status: "ended" };
  }

  const { groupId, id: linkId, maxPeople, organizationId } = link;

  const joined = await db.transaction((tx) =>
    join(tx, {
      account,
      groupId,
      linkId,
      locale,
      maxPeople,
      name,
      now: new Date(),
      organizationId,
    }),
  );

  changed(organizationId, account);
  return joined;
}

/**
 * Only once every account of whoever ran it is deleted, and never for somebody the company took out. An
 * account that's stopped for a while still counts, and so does somebody it asked who waits for a place while it's open:
 * they're next.
 */
async function isAbandoned(
  tx: TransactionClient,
  {
    account,
    isClosed,
    organizationId,
  }: Pick<Asking, "account" | "organizationId"> & { isClosed: boolean },
): Promise<boolean> {
  const door = systemDb(tx, organizationId);
  const asked = { organizationIds: [organizationId], roles: ["owns", "runs"] } as const;

  const [whoRuns, whoWaits, takenOut] = await Promise.all([
    findWhoCanAct(tx, asked),
    isClosed ? [] : findWhoCanAct(tx, { ...asked, waits: true }),
    door.$count(
      tables.teamsPeople,
      matching.teamsPeople({
        OR: [{ userId: account.id }, { email: account.email }],
        leftOn: { isNotNull: true },
      }),
    ),
  ]);

  return whoRuns.length + whoWaits.length + takenOut === 0;
}

/** They come in as anybody does, and own it in the same write, so nobody is left with a company they can't get into. */
async function takeOver(tx: TransactionClient, asking: Asking): Promise<Joined> {
  const { account, now, organizationId } = asking;
  const client = systemDb(tx, organizationId);
  const asked = await join(tx, asking);

  if (asked.status === "nameNeeded") {
    return asked;
  }

  await letGoneGo(tx, { now, organizationId });
  await openClosed(client, now);

  const { id: personId, name } = foundRow(
    await client.query.teamsPeople.findFirst({
      where: { leftOn: { isNull: true }, userId: account.id },
    }),
  );

  await becomeOwner(tx, { now, organizationId, personId });

  await writeZoonkHistory(tx, {
    entry: {
      aboutId: personId,
      after: { name, role: "owns" },
      before: null,
      what: "ownerByDomain",
    },
    organizationId,
  });

  return toJoined(tx, { opened: "opened", organizationId });
}

/**
 * When nobody's left to run the company, the domain is what says whose it is, so whoever has it opens it
 * again as its owner.
 */
export async function joinByDomain({
  address,
  locale,
  name,
}: {
  address: string;
  locale: SupportedLocale;
  name: string;
}): Promise<Joined> {
  const account = await readAccount();

  if (!account) {
    return { status: "unauthorized" };
  }

  const [company] = await findByDomain(db, { address, workDomain: account.workDomain });

  if (!company) {
    return { status: "ended" };
  }

  const { organizationId } = company;

  const joined = await db.transaction(async (tx): Promise<Joined> => {
    const now = new Date();
    await lockCompany(tx, organizationId);

    // Read again: somebody else can have opened it a moment ago.
    const { closedAt } = foundRow(
      await systemDb(tx, organizationId).query.teamsCompanies.findFirst({
        columns: { closedAt: true },
      }),
    );

    const isClosed = closedAt !== null;
    const asking = { account, locale, name, now, organizationId };

    if (await isAbandoned(tx, { account, isClosed, organizationId })) {
      return takeOver(tx, asking);
    }

    return isClosed ? { status: "ended" } : join(tx, asking);
  });

  changed(organizationId, account);
  return joined;
}
