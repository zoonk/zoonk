import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { addDays, toIsoDay } from "@zoonk/utils/calendar-day";
import { safeAsync } from "@zoonk/utils/error";
import { vi } from "vitest";
import { reconcileCompanyBill } from "../../brands/billing/handle-company-event";
import { type TeamsCapability } from "../access/define-teams-capability";
import { askTeams, runTeamsCapability } from "../access/run-teams-capability";
import { joinByDomain } from "../joining/ask-to-join";
import { acceptInvitation } from "../joining/invitation";
import { digestToken } from "../joining/tokens";
import { changeLastDay } from "../leaving/change-last-day";
import { authorizePayer } from "../money/change-plan";
import { listOwnerless } from "../people/_utils/owners";
import { readToday } from "../people/_utils/read-today";
import { changeRole } from "../people/change-role";
import { endStay } from "../people/stays";
import { deleteAccount, hasAccount } from "./delete-account";
import { type Act, type Name, type OwnerCase, listTeam } from "./owner-cases";
import { PEOPLE } from "./owner-model";
import { provenUser, signedInAs } from "./sign-in";
import { makeCompany } from "./teams-world";

type Member = { personId: string; userId: string };

/** Nobody signs in with an account that was banned or is gone, which it can be a moment later. */
async function actAs(userId: string, run: () => Promise<unknown>): Promise<void> {
  if (await hasAccount(userId)) {
    const { error } = await safeAsync(() => signedInAs(userId, run));

    if (error && (await hasAccount(userId))) {
      throw error;
    }
  }
}

/** One company with these people, and what each of them can do about who owns it. */
export async function makeOwnerWorld({
  deletion,
  passed,
  team,
}: Pick<OwnerCase, "deletion" | "passed" | "team">) {
  const { address, db: client, organizationId } = await makeCompany();
  const emailDomain = `${randomUUID()}.com`;
  await client.update(tables.teamsCompanies).set({ emailDomain });
  const zoe = await provenUser({ email: `zoe@${emailDomain}`, name: "Zoe" });
  const members = new Map<Name, Member>();
  const { today } = await readToday(client, new Date());

  for (const name of [...listTeam(team), "Mo" as const]) {
    const { came, role, roleSince } = PEOPLE[name];
    // oxlint-disable-next-line no-await-in-loop -- One after the other, as they came.
    const { email, id: userId } = await userFixture({ name });

    const { id: personId } = foundRow(
      // oxlint-disable-next-line no-await-in-loop -- The same.
      await client
        .insert(tables.teamsPeople)
        .values({
          approvedAt: new Date(came ?? "2026-01-03"),
          email,
          leavesOn: name === passed ? addDays(today, -1) : null,
          name,
          role,
          roleSince: roleSince ? new Date(roleSince) : null,
          userId,
        })
        .returning(),
    );

    if (came) {
      // oxlint-disable-next-line no-await-in-loop -- The same.
      await client.insert(tables.teamsStays).values({ fromDay: new Date(came), personId });
    }

    members.set(name, { personId, userId });
  }

  const token = randomUUID();

  const { email: niaEmail, id: niaId } = await provenUser({
    email: `nia@${emailDomain}`,
    name: "Nia",
  });

  await client
    .insert(tables.teamsPeople)
    .values({
      approvedAt: new Date(),
      email: niaEmail,
      inviteDigest: digestToken(token),
      inviteEndsAt: addDays(new Date(), 1),
      name: "Nia",
      role: "owns",
    });

  const get = (name: Name): Member => foundRow(members.get(name));

  const press = (name: Name, capability: TeamsCapability, sent: object): Promise<void> =>
    actAs(get(name).userId, () => runTeamsCapability({ capability, company: address, sent }));

  async function actAsZoe({ what }: Act): Promise<void> {
    if (what === "deletes") {
      await deleteAccount(zoe.id, deletion);
    } else {
      await actAs(zoe.id, () => joinByDomain({ address, locale: "en", name: "Zoe" }));
    }
  }

  async function act({ what, who }: Act): Promise<void> {
    if (who === "Nia") {
      await actAs(niaId, () => acceptInvitation(token, "en"));
      return;
    }

    if (who === "Zoe") {
      await actAsZoe({ what, who });
      return;
    }

    const { personId, userId } = get(who);

    if (what === "deletes") {
      await deleteAccount(userId, deletion);
    } else if (what === "is let back") {
      await db.update(tables.users).set({ banned: false }).where(eq(tables.users.id, userId));
    } else if (what === "is banned for good") {
      await db.update(tables.users).set({ banned: true }).where(eq(tables.users.id, userId));
    } else if (what === "is taken out") {
      await db.transaction((tx) => endStay(tx, { now: new Date(), organizationId, personId }));
    } else if (what === "leaves tomorrow") {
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
    /** Who could pay for it or stop it now: the first thing only an owner can do, asked as each of them. */
    listOwners: async () => {
      const everybody = [...members].map(([name, { userId }]) => ({ name, userId }));

      const answers = await Promise.all(
        [...everybody, { name: "Nia", userId: niaId }, { name: "Zoe", userId: zoe.id }].map(
          async ({ name, userId }) => {
            const { status } = (await hasAccount(userId))
              ? await signedInAs(userId, () =>
                  askTeams(authorizePayer, { company: address, input: {} }),
                )
              : { status: "gone" };

            return status === "ready" ? [name] : [];
          },
        ),
      );

      return answers.flat().toSorted();
    },
    passLastDays: () => vi.useFakeTimers({ now: addDays(new Date(), 3), toFake: ["Date"] }),
    runJob: () => reconcileCompanyBill(organizationId),
  };
}

export type OwnerWorld = Awaited<ReturnType<typeof makeOwnerWorld>>;
