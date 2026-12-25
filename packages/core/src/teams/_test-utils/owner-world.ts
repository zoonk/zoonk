import { db, eq, foundRow, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { addDays, toIsoDay } from "@zoonk/utils/calendar-day";
import { safeAsync } from "@zoonk/utils/error";
import { reconcileCompanyBill } from "../../brands/billing/handle-company-event";
import { type TeamsCapability } from "../access/define-teams-capability";
import { runTeamsCapability } from "../access/run-teams-capability";
import { everyCompanyDb } from "../access/system-db";
import { changeLastDay } from "../leaving/change-last-day";
import { listOwnerless } from "../people/_utils/owners";
import { readToday } from "../people/_utils/read-today";
import { changeRole } from "../people/change-role";
import { endLastDays } from "../people/end-last-days";
import { endStay } from "../people/stays";
import { deleteAccount, hasAccount } from "./delete-account";
import { type Act, type Name, type OwnerCase, listTeam } from "./owner-cases";
import { PEOPLE } from "./owner-model";
import { signedInAs } from "./sign-in";
import { makeCompany } from "./teams-world";

type Member = { personId: string; userId: string };

/** One company with these people, and what each of them can do about who owns it. */
export async function makeOwnerWorld({ deletion, team }: Pick<OwnerCase, "deletion" | "team">) {
  const { address, db: client, organizationId } = await makeCompany();
  const members = new Map<Name, Member>();

  for (const name of [...listTeam(team), "Mo" as const]) {
    const { came, role, roleSince } = PEOPLE[name];
    // oxlint-disable-next-line no-await-in-loop -- One after the other, as they came.
    const { id: userId } = await userFixture({ name });

    const { id: personId } = foundRow(
      // oxlint-disable-next-line no-await-in-loop -- The same.
      await client
        .insert(tables.teamsPeople)
        .values({
          approvedAt: new Date(came),
          name,
          role,
          roleSince: roleSince ? new Date(roleSince) : null,
          userId,
        })
        .returning(),
    );

    // oxlint-disable-next-line no-await-in-loop -- The same.
    await client.insert(tables.teamsStays).values({ fromDay: new Date(came), personId });
    members.set(name, { personId, userId });
  }

  const get = (name: Name): Member => foundRow(members.get(name));

  /** Nobody signs in with an account that was banned or is gone, which it can be a moment later. */
  async function press(name: Name, capability: TeamsCapability, sent: object): Promise<void> {
    const { userId } = get(name);

    if (await hasAccount(userId)) {
      const { error } = await safeAsync(() =>
        signedInAs(userId, () => runTeamsCapability({ capability, company: address, sent })),
      );

      if (error && (await hasAccount(userId))) {
        throw error;
      }
    }
  }

  async function act({ what, who }: Act): Promise<void> {
    const { personId, userId } = get(who);

    if (what === "deletes") {
      await deleteAccount(userId, deletion);
    } else if (what === "is banned for good") {
      await db.update(tables.users).set({ banned: true }).where(eq(tables.users.id, userId));
    } else if (what === "is taken out") {
      await db.transaction((tx) => endStay(tx, { now: new Date(), organizationId, personId }));
    } else if (what === "leaves tomorrow") {
      const { today } = await readToday(client, new Date());
      await press(who, changeLastDay, { day: toIsoDay(addDays(today, 1)), personId });
    } else if (what === "steps down") {
      await press(who, changeRole, { personId, role: "learns" });
    } else {
      await press(who, changeRole, { personId: get("Mo").personId, role: "owns" });
    }
  }

  return {
    act,
    isClosed: async () => foundRow(await client.query.teamsCompanies.findFirst()).closedAt !== null,
    isOwnerless: async () => (await listOwnerless(db, [organizationId])).length > 0,
    /** Who has the role, is there and has an account that works. */
    listOwners: async () => {
      const people = await everyCompanyDb(db).query.teamsPeople.findMany({
        where: { leftOn: { isNull: true }, organizationId, role: "owns" },
      });

      const accounts = await db.query.users.findMany({
        where: { banned: false, id: { in: people.flatMap(({ userId }) => userId ?? []) } },
      });

      return people
        .filter(({ userId }) => accounts.some(({ id }) => id === userId))
        .map(({ name }) => name)
        .toSorted();
    },
    passLastDays: () => endLastDays({ now: addDays(new Date(), 3), organizationId }),
    runJob: () => reconcileCompanyBill(organizationId),
  };
}

export type OwnerWorld = Awaited<ReturnType<typeof makeOwnerWorld>>;
