import "server-only";
import { toIdKey } from "../../library/_utils/shared-rows";
import { askSchool } from "../access/run-school-capability";
import { listOwnItemNames } from "./list-own-items";
import { listItemNames } from "./shared-items";

/** What stands for each of these, by its id: everyone's, and those of whoever asks' own schools. */
export async function nameItems(
  itemIds: readonly (string | null)[],
): Promise<Record<string, string>> {
  const asked = toIdKey(itemIds);
  const shared = await listItemNames(asked);
  const known = new Set(shared.map(({ id }) => id));
  const others = asked.filter((id) => !known.has(id));
  const own = others.length > 0 ? await askSchool(listOwnItemNames, { itemIds: others }) : null;

  return Object.fromEntries(
    [...shared, ...(own?.status === "ready" ? own.data.items : [])].map(({ id, title }) => [
      id,
      title,
    ]),
  );
}
