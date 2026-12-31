import { db, foundRow, matching, tables } from "@zoonk/db";
import { lessonIconFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { READY_SITUATIONS } from "../../../practice/ready/ready-situations";
import { sofaArrivedTorn } from "../../../practice/ready/sofa-arrived-torn";
import { getLawPicture } from "../../../requirements/law-pictures";
import { lawCards } from "../../../requirements/requirements";
import { WORK_PICTURES } from "../../../requirements/work-pictures";
import { type TeamsWorld } from "../teams-world";

/** A picture for whatever can have one. The library's are everybody's, so another test may have drawn them first. */
export async function fillPictures({
  db: client,
  draft,
  organizationId,
}: TeamsWorld): Promise<void> {
  const names = new Set([
    ...lawCards.map((card) => getLawPicture(card)),
    ...READY_SITUATIONS.map(({ picture }) => picture),
    ...Object.values(WORK_PICTURES),
  ]);

  await db
    .insert(tables.lessonIcons)
    .values(
      [...names].map((name) => ({
        model: "test",
        name,
        promptVersion: "test",
        runId: "test",
        smallUrl: "https://example.test/small.webp",
        status: "completed" as const,
        styleVersion: 1,
        tags: [],
        url: "https://example.test/large.webp",
      })),
    )
    .onConflictDoNothing();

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

  await client
    .update(tables.teamsSituations)
    .set({ readyId: sofaArrivedTorn.id })
    .where(matching.teamsSituations({ readyId: { isNull: true } }));
}
