import "server-only";
import { toIdKey } from "../../library/_utils/shared-rows";
import { askSchool } from "../access/run-school-capability";
import { type PicturedItem } from "./library-contract";
import { listOwnItemNames } from "./list-own-items";
import { listItemNames } from "./shared-items";
import { pictureOwnTopics } from "./topic-pictures";

/** A school's own topics, for somebody of that school. */
async function nameOwnItems(itemIds: string[]): Promise<PicturedItem[]> {
  "use cache: private";

  const own = await askSchool(listOwnItemNames, { itemIds });
  return own.status === "ready" ? pictureOwnTopics(own.data.items) : [];
}

/** What stands for each of these: everyone's, and those of whoever asks' own schools. */
export async function nameItems(itemIds: readonly (string | null)[]): Promise<PicturedItem[]> {
  const asked = toIdKey(itemIds);
  const shared = await listItemNames(asked);
  const known = new Set(shared.map(({ id }) => id));
  const others = asked.filter((id) => !known.has(id));

  return others.length > 0 ? [...shared, ...(await nameOwnItems(others))] : shared;
}
