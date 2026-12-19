import "server-only";
import { chunk } from "@zoonk/utils/chunk";
import { cacheTag } from "next/cache";

/** Next drops one `cacheTag()` call's tags past the 128th. */
const TAGS_PER_CALL = 128;

export function cacheTagEach(ids: readonly string[], toTag: (id: string) => string): void {
  chunk(ids, TAGS_PER_CALL).forEach((batch) => {
    cacheTag(...batch.map((id) => toTag(id)));
  });
}
