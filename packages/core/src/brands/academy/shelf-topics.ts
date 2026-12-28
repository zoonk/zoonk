import { type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { type ClaimedAcademy, type ClaimedCourse } from "./keep-academy-claims";

type Page = { language: string; organizationId: string };

async function addTopic(
  tx: TransactionClient,
  { language, name, organizationId }: Page & { name: string },
): Promise<string> {
  const position = await tx.$count(
    tables.brandTopics,
    eq(tables.brandTopics.organizationId, organizationId),
  );

  const { id } = foundRow(
    await tx.insert(tables.brandTopics).values({ organizationId, position }).returning(),
  );

  await tx.insert(tables.brandTopicWords).values({ language, name, topicId: id });
  return id;
}

/**
 * The writer groups courses by who they're for. Each group is a topic, the page's own by its name, and
 * the one without a name is the courses on none.
 */
export async function openShelfTopics(
  tx: TransactionClient,
  { shelves, ...page }: Page & { shelves: ClaimedAcademy["shelves"] },
): Promise<{ hasNew: boolean; topics: { courses: ClaimedCourse[]; topicId: string | null }[] }> {
  const words = await tx.query.brandTopicWords.findMany({
    where: { language: page.language, topic: { organizationId: page.organizationId } },
  });

  const known = new Map(words.map(({ name, topicId }) => [normalizeString(name), topicId]));
  const topics: { courses: ClaimedCourse[]; topicId: string | null }[] = [];
  const before = known.size;

  for (const { courses, for: name } of shelves) {
    const key = normalizeString(name);

    if (!key) {
      topics.push({ courses, topicId: null });
      continue;
    }

    // oxlint-disable-next-line no-await-in-loop -- Topics take their places in order.
    const topicId = known.get(key) ?? (await addTopic(tx, { ...page, name }));
    known.set(key, topicId);
    topics.push({ courses, topicId });
  }

  return { hasNew: known.size > before, topics };
}
