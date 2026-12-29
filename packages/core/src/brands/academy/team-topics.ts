import { asc, db } from "@zoonk/db";

export type TeamTopic = {
  /** What another of the page's languages calls it, until it's written in this one. */
  elsewhere: string | null;
  id: string;
  /** Null until it's written in this language. */
  name: string | null;
};

/** Every topic of a company's page in its order, for its team to change. */
export async function listTeamTopics({
  language,
  organizationId,
}: {
  language: string;
  organizationId: string;
}): Promise<TeamTopic[]> {
  const topics = await db.query.brandTopics.findMany({
    orderBy: (row) => [asc(row.position), asc(row.id)],
    where: { organizationId },
    with: { words: { orderBy: { language: "asc" } } },
  });

  return topics.map(({ id, words }) => {
    const name = words.find((said) => said.language === language)?.name ?? null;
    return { elsewhere: name ? null : (words[0]?.name ?? null), id, name };
  });
}
