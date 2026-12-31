import "server-only";
import { type TransactionClient, db } from "@zoonk/db";

/** The id of each of these names the library has drawn. */
export async function findDrawnIcons(
  names: Iterable<string>,
  client: TransactionClient = db,
): Promise<ReadonlyMap<string, string>> {
  const icons = await client.query.lessonIcons.findMany({
    columns: { id: true, name: true },
    where: { name: { in: [...new Set(names)] }, status: "completed" },
  });

  return new Map(icons.map((icon) => [icon.name, icon.id]));
}
