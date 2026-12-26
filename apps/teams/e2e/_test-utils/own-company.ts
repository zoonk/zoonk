import { type BrowserContext } from "@playwright/test";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { db, foundRow, tables } from "../../../../packages/db/src/index";
import { signInNewPerson } from "../account";
import { startPaying } from "../paying";

const FIRST_DAY = new Date("2026-03-02");

/** A paying company in New York: Maya owns it and is logged in, and Carla is on its list. */
export async function openOwnCompany({
  baseURL,
  context,
}: {
  baseURL: string | undefined;
  context: BrowserContext;
}): Promise<string> {
  const email = await signInNewPerson({ baseURL, context, name: "Maya Torres" });

  const user = foundRow(
    await db.query.users.findFirst({ columns: { id: true }, where: { email } }),
  );

  const address = `finch-${uniqueTag()}`;
  const joined = { approvedAt: FIRST_DAY, firstDay: FIRST_DAY };

  const { id: organizationId } = foundRow(
    await db
      .insert(tables.organizations)
      .values({ kind: "teams", name: address, slug: address })
      .returning(),
  );

  await db
    .insert(tables.teamsCompanies)
    .values({
      address,
      country: "US",
      languages: ["en"],
      organizationId,
      region: "NY",
      timeZone: "America/New_York",
    });

  const people = await db
    .insert(tables.teamsPeople)
    .values([
      { ...joined, email, name: "Maya Torres", organizationId, role: "owns", userId: user.id },
      { ...joined, email: `carla-${address}@finch.example`, name: "Carla Mendes", organizationId },
    ])
    .returning();

  if (people.length > 0) {
    await db
      .insert(tables.teamsStays)
      .values(people.map(({ id: personId }) => ({ fromDay: FIRST_DAY, organizationId, personId })));
  }

  await startPaying(address);
  return address;
}
