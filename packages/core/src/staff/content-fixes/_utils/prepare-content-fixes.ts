import { prisma } from "@zoonk/db";
import { chunk } from "@zoonk/utils/chunk";
import {
  type ChangeResolver,
  type PreparedFix,
  resolveContentFix,
  withEffects,
} from "./prepare-content-fix";
import { type Refusal } from "./resolved-change";

type Prepared = Refusal | { fix: PreparedFix; ok: true };

/** Each fix holds a pool connection while it's checked. */
const CHECKED_AT_ONCE = 4;

/**
 * Resolves a fix from one snapshot, so a shared row another writer changes between two of its
 * reads, such as a word getting its recording, can't refuse it. Effects are read after.
 */
async function prepareContentFix(resolvers: readonly ChangeResolver[]): Promise<Prepared> {
  const resolved = await prisma.$transaction((tx) => resolveContentFix(tx, resolvers), {
    isolationLevel: "RepeatableRead",
  });

  return resolved.ok ? { fix: await withEffects(prisma, resolved.fix), ok: true } : resolved;
}

export async function prepareContentFixes(
  batch: readonly (readonly ChangeResolver[])[],
): Promise<Prepared[]> {
  const results: Prepared[] = [];

  for (const part of chunk(batch, CHECKED_AT_ONCE)) {
    // oxlint-disable-next-line no-await-in-loop -- a part waits for the connections the last one held
    results.push(...(await Promise.all(part.map((resolvers) => prepareContentFix(resolvers)))));
  }

  return results;
}
