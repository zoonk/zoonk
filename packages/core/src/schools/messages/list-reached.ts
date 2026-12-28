import "server-only";
import { type SchoolsDb } from "../access/in-schools";
import { openChannels } from "./channels/open-channels";
import { listWaysToReach } from "./plan-delivery";
import { listFamilies } from "./write-message";

/**
 * By child, the adults a message about them gets to today: something still reaches them, or they log in and read
 * it here. One with a phone nobody can write to is on the child's page all the same.
 */
export async function listReached(db: SchoolsDb, children: readonly string[]) {
  const { heard, recipients } = await listFamilies(db, children);

  const adults = await db.query.schoolPeople.findMany({
    where: { id: { in: recipients.map(({ personId }) => personId) } },
    with: { contacts: true, logins: { columns: { id: true }, limit: 1 } },
  });

  const channels = new Set(openChannels().keys());

  const reached = new Map(
    adults.flatMap((adult) =>
      adult.logins.length > 0 || listWaysToReach({ channels, contacts: adult.contacts }).length > 0
        ? [[adult.id, adult] as const]
        : [],
    ),
  );

  return new Map(
    children.map((childId) => [
      childId,
      (heard.get(childId) ?? []).flatMap((adultId) => reached.get(adultId) ?? []),
    ]),
  );
}
