import { prisma } from "@zoonk/db";
import { inWaves } from "@zoonk/utils/waves";
import { type FixScope } from "./fix-scope";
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
async function prepareContentFix(
  resolvers: readonly ChangeResolver[],
  scope: FixScope,
): Promise<Prepared> {
  const resolved = await prisma.$transaction((tx) => resolveContentFix(tx, resolvers, scope), {
    isolationLevel: "RepeatableRead",
  });

  return resolved.ok ? { fix: await withEffects(prisma, resolved.fix), ok: true } : resolved;
}

export async function prepareContentFixes(
  batch: readonly (readonly ChangeResolver[])[],
  scope: FixScope,
): Promise<Prepared[]> {
  return inWaves(batch, CHECKED_AT_ONCE, (resolvers) => prepareContentFix(resolvers, scope));
}
