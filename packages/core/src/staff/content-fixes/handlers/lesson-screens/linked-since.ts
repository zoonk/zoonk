import { isDeepStrictEqual } from "node:util";
import { type StoredScreens, storedScreensSchema } from "./schema";

/**
 * When several fixes in one approval declare the same new word or sentence, the first creates
 * the shared row and the others, prepared again, link it. That is what proposing them now would
 * write, so they stay approved: returns the clips they no longer need, or null when `fresh`
 * differs from `stored` in any other way.
 */
export function sharedRowsLinkedSince(stored: StoredScreens, fresh: unknown): string[] | null {
  const parsed = storedScreensSchema.safeParse(fresh);

  if (!parsed.success) {
    return null;
  }

  const created = new Map(
    (stored.mediaLinks ?? []).flatMap((link) =>
      "id" in link && link.create ? [[link.id, link.key] as const] : [],
    ),
  );

  const linked = new Map<string, string>();

  for (const kind of ["words", "sentences"] as const) {
    for (const [index, row] of stored.after[kind].entries()) {
      const now = parsed.data.after[kind][index];

      if (now && now.id !== row.id && created.has(row.id)) {
        linked.set(now.id, row.id);
      }
    }
  }

  if (linked.size === 0) {
    return null;
  }

  let json = JSON.stringify(parsed.data);

  for (const [existing, allocated] of linked) {
    json = json.replaceAll(existing, allocated);
  }

  const renamed = storedScreensSchema.parse(JSON.parse(json));
  const allocatedIds = new Set(linked.values());

  const withoutClip = <Row extends { audioUrl: string | null; id: string }>(row: Row): Row =>
    allocatedIds.has(row.id) ? { ...row, audioUrl: null } : row;

  const mediaLinks = (stored.mediaLinks ?? []).filter(
    (link) => !("id" in link && allocatedIds.has(link.id)),
  );

  const { mediaLinks: _links, ...rest } = stored;

  const expected = { ...rest, ...(mediaLinks.length > 0 && { mediaLinks }) };

  const actual = {
    ...renamed,
    after: {
      ...renamed.after,
      sentences: renamed.after.sentences.map((row) => withoutClip(row)),
      words: renamed.after.words.map((row) => withoutClip(row)),
    },
  };

  return isDeepStrictEqual(actual, expected)
    ? [...allocatedIds].flatMap((id) => created.get(id) ?? [])
    : null;
}
