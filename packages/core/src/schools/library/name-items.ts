import "server-only";
import { toIdKey } from "../../library/_utils/shared-rows";
import { askSchool } from "../access/run-school-capability";
import { type PicturedItem } from "./library-contract";
import { listOwnItemNames } from "./list-own-items";
import { listItemNames } from "./shared-items";

/** What stands for each of these: everyone's, and those of whoever asks' own schools, which have no picture. */
export async function nameItems(itemIds: readonly (string | null)[]): Promise<PicturedItem[]> {
  const asked = toIdKey(itemIds);
  const shared = await listItemNames(asked);
  const known = new Set(shared.map(({ id }) => id));
  const others = asked.filter((id) => !known.has(id));
  const own = others.length > 0 ? await askSchool(listOwnItemNames, { itemIds: others }) : null;

  return [
    ...shared,
    ...(own?.status === "ready" ? own.data.items.map((item) => ({ ...item, picture: null })) : []),
  ];
}
