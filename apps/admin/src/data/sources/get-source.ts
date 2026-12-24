import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { trackedAnalyticsUserRelationWhere } from "@/data/stats/_utils/analytics-user-filter";
import { prisma } from "@zoonk/db";

const SOURCE_EXCERPT_LENGTH = 3000;

const cachedGetSource = cacheAdminData(async (sourceId: string) => {
  const [source, publicText] = await Promise.all([
    prisma.orm.public.Source.where({ id: sourceId })
      .select(
        "contentHash",
        "createdAt",
        "fetchedAt",
        "id",
        "kind",
        "language",
        "mimeType",
        "nextCheckAt",
        "publisher",
        "reusePolicy",
        "structure",
        "title",
        "updatedAt",
        "url",
        "validUntil",
        "visibility",
      )
      .include("changeNotices", (notices) => notices.count())
      .include("examBlueprints", (exams) => exams.count())
      .include("items", (items) => items.count())
      .include("learnerSources", (sources) =>
        sources.where(trackedAnalyticsUserRelationWhere).count(),
      )
      .include("owner", (owner) => owner.select("email", "id", "name"))
      .first(),
    prisma.orm.public.Source.where({ id: sourceId, visibility: "public" })
      .select("extractedText")
      .first(),
  ]);

  if (!source) {
    return null;
  }

  if (source.visibility === "private") {
    return {
      createdAt: source.createdAt,
      examBlueprints: source.examBlueprints,
      fetchedAt: source.fetchedAt,
      id: source.id,
      items: source.items,
      kind: source.kind,
      language: source.language,
      learnerSources: source.learnerSources,
      owner: source.owner,
      updatedAt: source.updatedAt,
      visibility: "private" as const,
    };
  }

  return {
    ...source,
    excerpt: publicText?.extractedText?.slice(0, SOURCE_EXCERPT_LENGTH) ?? null,
    textLength: publicText?.extractedText?.length ?? 0,
    visibility: "public" as const,
  };
});

type AdminSource = NonNullable<Awaited<ReturnType<typeof getSource>>>;
export type AdminPublicSource = Extract<AdminSource, { visibility: "public" }>;
export type AdminPrivateSource = Extract<AdminSource, { visibility: "private" }>;

/** A private upload is personal data: only its metadata leaves this function. */
export async function getSource(sourceId: string) {
  return cachedGetSource(sourceId);
}
