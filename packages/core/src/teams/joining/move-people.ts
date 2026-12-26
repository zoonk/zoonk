import "server-only";
import { db, eq, tables } from "@zoonk/db";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getTeamsTag } from "../access/run-teams-capability";
import { systemDb } from "../access/system-db";
import { settle } from "../people/keep-owned";
import { addLot } from "./_utils/add-lot";
import { agreedSchema, madeSchema } from "./_utils/list-contract";
import { undoLot } from "./_utils/undo-lot";

const LOT = 100;

/**
 * In a write of its own. It goes on from what's saved, so it can stop anywhere, start again and be asked by
 * two at once: they take turns. It answers whether more is left.
 */
export async function movePeople({
  listId,
  organizationId,
}: {
  listId: string;
  organizationId: string;
}): Promise<{ isDone: boolean }> {
  const isDone = await db.transaction(async (tx) => {
    await settle(tx, organizationId);

    const client = systemDb(tx, organizationId);

    const list = await client.query.teamsImports.findFirst({
      where: { id: listId, kind: "people" },
    });

    const agreed = agreedSchema.safeParse(list?.rows);
    const made = madeSchema.safeParse(list?.made);

    if (!agreed.success || !made.success) {
      return true;
    }

    const now = new Date();
    const given = { made: made.data, now, organizationId, size: LOT };

    if (made.data.state === "adding") {
      const next = await addLot(tx, { ...given, agreed: agreed.data, listId });

      await client
        .update(tables.teamsImports)
        .set({ made: next })
        .where(eq(tables.teamsImports.id, listId));

      return next.state === "added";
    }

    if (made.data.state === "undoing") {
      const next = await undoLot(tx, { ...given, since: list?.appliedAt ?? now });
      const isUndone = next.state === "undone";

      await client
        .update(tables.teamsImports)
        .set(isUndone ? { made: null, rows: null } : { made: next })
        .where(eq(tables.teamsImports.id, listId));

      return isUndone;
    }

    return true;
  });

  revalidateCacheTags([getTeamsTag(organizationId)]);
  return { isDone };
}
