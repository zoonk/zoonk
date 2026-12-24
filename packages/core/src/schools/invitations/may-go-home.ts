import "server-only";
import { type SchoolsDb } from "../access/in-schools";
import { openChannels } from "../messages/channels/open-channels";
import { type ReachableContact, listWaysToReach } from "../messages/plan-delivery";

/**
 * Whose letters don't go home in a child's bag, because nothing else could tell whose hands they're in: we can't
 * send these adults a code, and another adult of a child of theirs may not see that child. It opens every child
 * they have here, so a brother in another class counts too.
 */
export async function listHandedOver(
  db: SchoolsDb,
  people: readonly { contacts: readonly ReachableContact[]; id: string }[],
): Promise<ReadonlySet<string>> {
  const channels = new Set(openChannels().keys());

  const unreached = people.filter(
    ({ contacts }) => listWaysToReach({ channels, contacts }).length === 0,
  );

  const risky = await db.guardian.findMany({
    select: { adultId: true },
    where: {
      adultId: { in: unreached.map(({ id }) => id) },
      child: { adults: { some: { maySee: false } } },
      maySee: true,
    },
  });

  return new Set(risky.map(({ adultId }) => adultId));
}
