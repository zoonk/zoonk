import "server-only";
import { type OnboardingDraft, type TransactionClient, and, listOf, prisma } from "@zoonk/db";
import { type MaterialSource } from "../../../library/sources/material-pages";
import { findOwnSources } from "../../../library/sources/own-sources";
import { MATERIAL_SOURCE, toReadableMaterial } from "../../../library/sources/readable-material";
import { SOURCE_READING, getSourceReadStatus } from "../../../library/sources/source-read-status";
import { type DraftSource } from "../onboarding-contract";

type DraftMaterialKey = Pick<OnboardingDraft, "organizationId" | "sourceIds" | "userId">;

function inOrder<TSource extends { id: string }>({
  ids,
  sources,
}: {
  ids: readonly string[];
  sources: TSource[];
}): TSource[] {
  return ids.flatMap((id) => sources.find((source) => source.id === id) ?? []);
}

function findDraftUploads(draft: DraftMaterialKey, db: TransactionClient = prisma) {
  const { organizationId, userId } = draft;
  const sourceIds = listOf(draft.sourceIds);
  return findOwnSources({ db, organizationId, origin: "upload", sourceIds, userId });
}

/** The draft's uploads the goal is created with; `materialMissing` when one is gone. */
export async function readDraftSources(
  draft: DraftMaterialKey,
  db: TransactionClient = prisma,
): Promise<{ materialMissing: boolean; sources: DraftSource[] }> {
  if (listOf(draft.sourceIds).length === 0) {
    return { materialMissing: false, sources: [] };
  }

  const uploads = await findDraftUploads(draft, db);

  if (uploads.resolved.length === 0) {
    return { materialMissing: true, sources: [] };
  }

  const found = await db.orm.public.Source.where((source) => source.id.in(uploads.resolved))
    .select(...SOURCE_READING, "id", "title")
    .all();

  return {
    materialMissing: uploads.unresolved.length > 0 || found.length !== uploads.resolved.length,
    sources: inOrder({ ids: uploads.resolved, sources: found }).map((source) => ({
      id: source.id,
      readStatus: getSourceReadStatus(source),
      title: source.title,
    })),
  };
}

/** Internal: the run reading the draft holds its learner's authorization. */
export async function loadDraftMaterial(draft: DraftMaterialKey): Promise<MaterialSource[]> {
  if (listOf(draft.sourceIds).length === 0) {
    return [];
  }

  const { resolved } = await findDraftUploads(draft);

  const sources = await prisma.orm.public.Source.where((source) =>
    and(source.extractedText.isNotNull(), source.id.in(resolved)),
  )
    .select(...MATERIAL_SOURCE)
    .all();

  return toReadableMaterial(inOrder({ ids: resolved, sources }));
}
