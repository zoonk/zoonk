import "server-only";
import { type Filter, type TransactionClient, and } from "@zoonk/db";
import { readDatabaseFacts } from "../../_utils/read-database-facts";

/** A team's questions and lessons the learner can no longer open, since a mistake keeps its own copy. */
export async function loadHiddenSources({
  itemIds,
  lessonIds,
  tx,
  userId,
}: {
  itemIds: readonly string[];
  lessonIds: readonly string[];
  tx: TransactionClient;
  userId: string;
}): Promise<Set<string>> {
  /** The company's team no longer holds the learner. */
  const left = (row: Pick<Parameters<Filter<"Lesson">>[0], "organization">) =>
    row.organization.some((organization) => organization.members.none({ userId }));

  const [items, lessons] = await readDatabaseFacts(
    tx,
    () =>
      itemIds.length > 0
        ? tx.orm.public.Item.where((row) =>
            and(left(row), row.id.in([...new Set(itemIds)]), row.teamOnly.eq(true)),
          )
            .select("id")
            .all()
        : [],
    () =>
      lessonIds.length > 0
        ? tx.orm.public.Lesson.where((row) =>
            and(
              left(row),
              row.id.in([...new Set(lessonIds)]),
              row.ownerId.isNull(),
              row.visibility.eq("private"),
            ),
          )
            .select("id")
            .all()
        : [],
  );

  return new Set([...items, ...lessons].map((row) => row.id));
}
