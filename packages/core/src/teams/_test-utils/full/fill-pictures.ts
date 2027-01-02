import { db, foundRow, matching, tables } from "@zoonk/db";
import { lessonIconFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { toSlug } from "@zoonk/utils/string";
import { READY_SITUATIONS } from "../../../practice/ready/ready-situations";
import { getLawPicture } from "../../../requirements/law-pictures";
import { lawCards } from "../../../requirements/requirements";
import { type TeamsWorld } from "../teams-world";

/** The library's are everybody's, so another test may have drawn them first, or reads these. */
export async function drawLibrary(): Promise<void> {
  const names = new Set([
    ...lawCards.map((card) => getLawPicture(card)),
    ...READY_SITUATIONS.map(({ picture }) => picture),
  ]);

  await db
    .insert(tables.lessonIcons)
    .values(
      [...names].map((name) => ({
        model: "test",
        name,
        promptVersion: "test",
        runId: "test",
        smallUrl: `https://example.test/${toSlug(name)}-96.webp`,
        status: "completed" as const,
        styleVersion: 1,
        tags: [],
        url: `https://example.test/${toSlug(name)}-256.webp`,
      })),
    )
    .onConflictDoNothing();
}

/** A picture for whatever can have one. */
export async function fillPictures({
  db: client,
  draft,
  organizationId,
}: TeamsWorld): Promise<void> {
  await drawLibrary();
  const own = foundRow(await lessonIconFixture());

  await db
    .update(tables.lessons)
    .set({ iconId: own.id })
    .where(
      matching.lessons({ OR: [{ organizationId }, { id: { in: [...draft.library.lessonIds] } }] }),
    );

  await client
    .update(tables.teamsTrainings)
    .set({ iconId: own.id })
    .where(matching.teamsTrainings({ cardId: { isNull: true } }));
}
