import "server-only";
import { toIdKey } from "../../library/_utils/shared-rows";
import { listItemNames } from "./shared-items";

/** What stands for each of these, by its id. */
export async function nameItems(
  itemIds: readonly (string | null)[],
): Promise<Record<string, string>> {
  const named = await listItemNames(toIdKey(itemIds));
  return Object.fromEntries(named.map(({ id, title }) => [id, title]));
}
