import "server-only";
import { db, foundRow, matching, tables, type TransactionClient } from "@zoonk/db";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { io } from "next/cache";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getUserSessionCacheTag } from "../../cache/tags";
import { writeZoonkHistory } from "../access/history";
import { getTeamsTag } from "../access/run-teams-capability";
import { everyCompanyDb, systemDb } from "../access/system-db";
import { oweMessages } from "../messages/owe-message";
import { lockCompany } from "../people/_utils/lock-company";
import { readToday } from "../people/_utils/read-today";
import { type OpenedStay, openStay } from "../people/stays";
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
  const { address } = await systemDb(tx, organizationId).teamsCompany.findFirstOrThrow({
    select: { address: true },
  });

  return opened === "opened" ? { address, status: "in" } : { status: "waits" };
}

/** They get in without a yes: the company named them itself. */
async function findListed(
  tx: TransactionClient,
  { account, organizationId }: Pick<Asking, "account" | "organizationId">,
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

  return listed ?? null;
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
  const listed = await findListed(tx, { account, organizationId });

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

  const given = name.trim().slice(0, MAX_NAME);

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
  return everyCompanyDb(db).teamsLink.findFirst({
    include: { company: { select: { color: true } } },
    where: {
      company: { closedAt: null },
      digest: digestToken(token),
      endsAt: { gt: now },
      kind: "join",
      stoppedAt: null,
    },
  });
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
 * account that's stopped for a while still counts.
 */
async function isAbandoned(
  tx: TransactionClient,
  { account, organizationId }: Pick<Asking, "account" | "organizationId">,
): Promise<boolean> {
  const { teamsPerson } = systemDb(tx, organizationId);

  const [whoRuns, takenOut] = await Promise.all([
    teamsPerson.count({
      where: { leftOn: null, role: { in: ["runs", "owns"] }, userId: { not: null } },
    }),
    teamsPerson.count({
      where: { OR: [{ userId: account.id }, { email: account.email }], leftOn: { not: null } },
    }),
  ]);

  return whoRuns === 0 && takenOut === 0;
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

  const company =
    account.workDomain === null
      ? null
      : await everyCompanyDb(db).teamsCompany.findFirst({
          where: { address, closedAt: null, emailDomain: account.workDomain },
        });

  if (!company) {
    return { status: "ended" };
  }

  const { organizationId } = company;

  const joined = await db.transaction(async (tx) => {
    const now = new Date();
    const asked = await join(tx, { account, locale, name, now, organizationId });

    if (asked.status === "nameNeeded" || !(await isAbandoned(tx, { account, organizationId }))) {
      return asked;
    }

    const [person] = await systemDb(tx, organizationId).teamsPerson.updateManyAndReturn({
      data: { approvedAt: now, role: "owns" },
      where: { leftOn: null, userId: account.id },
    });

    if (!person) {
      return asked;
    }

    await writeZoonkHistory(tx, {
      entry: {
        aboutId: person.id,
        after: { name: person.name, role: "owns" },
        before: null,
        what: "ownerByDomain",
      },
      organizationId,
    });

    const opened = await openStay(tx, { now, organizationId, personId: person.id });
    return toJoined(tx, { opened, organizationId });
  });

  changed(organizationId, account);
  return joined;
}
