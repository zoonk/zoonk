import "server-only";
import { type ContentStage } from "@zoonk/db/enums";
import { SHARED_LIBRARY } from "@zoonk/db/school-models";
import { type changeSharedLibrary } from "../access/shared-library";
import { toJson } from "../work/to-json";
import { planChecksSchema, planContentSchema, toItemsKey } from "./plan-content";

type LibraryDb = Parameters<Parameters<typeof changeSharedLibrary>[0]>[0];

type PlanPlace = { itemIds: string[]; language: string; stage: ContentStage | null };
type PlanWritten = { model: string | null; promptVersion: string | null; runId: string | null };

/** One plan's next version. A version never changes: whoever printed one keeps what they printed. */
export async function addPlanVersion({
  checks,
  content,
  db,
  place: { itemIds, language, stage },
  written,
}: {
  checks: unknown;
  content: unknown;
  db: LibraryDb;
  place: PlanPlace;
  written: PlanWritten;
}): Promise<string> {
  const itemsKey = toItemsKey(itemIds);
  const versions = { itemsKey, language, schoolId: SHARED_LIBRARY, stage };
  await db.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${itemsKey}, 0))::text`;

  const last = await db.teachingPlan.findFirst({
    orderBy: { version: "desc" },
    select: { version: true },
    where: versions,
  });

  const { id } = await db.teachingPlan.create({
    data: {
      ...written,
      checks: toJson(planChecksSchema.parse(checks)),
      content: toJson(planContentSchema.parse(content)),
      generatedAt: new Date(),
      itemIds: itemIds.toSorted(),
      itemsKey,
      language,
      stage,
      version: (last?.version ?? 0) + 1,
    },
    select: { id: true },
  });

  return id;
}
