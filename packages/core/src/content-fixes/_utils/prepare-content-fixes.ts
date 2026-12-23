import { isPrismaTransactionTimeoutError, prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { inWaves } from "@zoonk/utils/waves";
import { type FixScope } from "./fix-scope";
import {
  type ChangeResolver,
  type PreparedFix,
  resolveContentFix,
  withEffects,
} from "./prepare-content-fix";
import { type Refusal, refuse } from "./resolved-change";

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
  const { data: resolved, error } = await safeAsync(() =>
    prisma.$transaction((tx) => resolveContentFix(tx, resolvers, scope), {
      isolationLevel: "RepeatableRead",
    }),
  );

  if (error) {
    if (isPrismaTransactionTimeoutError(error)) {
      return refuse("This took too long to check. Send it in smaller parts.");
    }

    throw error;
  }

  return resolved.ok ? { fix: await withEffects(prisma, resolved.fix), ok: true } : resolved;
}

export async function prepareContentFixes(
  batch: readonly (readonly ChangeResolver[])[],
  scope: FixScope,
): Promise<Prepared[]> {
  return inWaves(batch, CHECKED_AT_ONCE, (resolvers) => prepareContentFix(resolvers, scope));
}
