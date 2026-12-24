import "server-only";
import { type LibraryIdentityCandidate } from "@zoonk/ai/tasks/identity/library-identity-subject";
import { type Filter, type TransactionClient, and, listOf, prisma, sql } from "@zoonk/db";
import { scopeIdentityKey } from "@zoonk/utils/identity-key";
import { normalizeString } from "@zoonk/utils/string";
import { type IdentityKindSearch, type MindMapIdentityRequest } from "../_utils/identity-requests";
import { CHAPTER_DOCUMENT, MIND_MAP_DOCUMENT } from "../_utils/search-documents";
import { type TextSearch, findRankedIds } from "../_utils/text-search-sql";

/**
 * A chapter's finished map can be copied into a public map with no model call only when everything
 * about it is shared and settled: a public chapter nobody owns, for no language course, whose map
 * is finished, has a picture that passed its word check and owes no redraw. A private chapter never
 * qualifies, whatever its title or map.
 */
export function adoptableChapterMapWhere({
  language,
  normalizedTitle,
}: {
  language: string;
  normalizedTitle?: string;
}): Filter<"ChapterMindMap"> {
  return (row) =>
    and(
      row.chapter.some((chapter) =>
        and(
          chapter.language.eq(language),
          ...(normalizedTitle === undefined ? [] : [chapter.normalizedTitle.eq(normalizedTitle)]),
          chapter.ownerId.isNull(),
          chapter.targetLanguage.isNull(),
          chapter.visibility.eq("public"),
        ),
      ),
      row.imageCheckedAt.isNotNull(),
      row.imageUrl.isNotNull(),
      row.redrawOwedAt.isNull(),
      row.status.eq("completed"),
      row.structure.isNotNull(),
    );
}

function adoptableChapterSql(language: string) {
  return sql`c.visibility = 'public'
    AND c.owner_id IS NULL
    AND c.target_language IS NULL
    AND c.language = ${language}
    AND EXISTS (
      SELECT 1 FROM chapter_mind_maps m
      WHERE m.chapter_id = c.id
        AND m.status = 'completed'
        AND m.structure IS NOT NULL
        AND m.image_url IS NOT NULL
        AND m.image_checked_at IS NOT NULL
        AND m.redraw_owed_at IS NULL
    )`;
}

export function getMindMapIdentityKey(title: string): string {
  return normalizeString(title);
}

/**
 * A private map is the request that made it: the same words and material from one learner open one
 * map, and other words make another even when a model reads the same title from both.
 */
export function getPrivateMindMapIdentityKey({
  inputHash,
  ownerId,
}: {
  inputHash: string;
  ownerId: string;
}): string {
  return scopeIdentityKey({ key: `request:${inputHash}`, ownerId });
}

/** A public map under the same key is the same map, joined whatever its state. */
export async function findPublicMindMapByKey(
  { identityKey, language }: { identityKey: string; language: string },
  client: TransactionClient = prisma,
) {
  return client.orm.public.MindMap.where({ identityKey, language, visibility: "public" }).first();
}

async function findExactMindMap(request: MindMapIdentityRequest): Promise<string | null> {
  const identityKey = getMindMapIdentityKey(request.title);
  const map = await findPublicMindMapByKey({ identityKey, language: request.language });

  if (map) {
    return map.id;
  }

  const chapterMap = await prisma.orm.public.ChapterMindMap.where(
    adoptableChapterMapWhere({ language: request.language, normalizedTitle: identityKey }),
  )
    .orderBy((row) => row.createdAt.asc())
    .select("chapterId")
    .first();

  return chapterMap?.chapterId ?? null;
}

/**
 * Public maps whose picture passed its check, and chapters whose finished map can be copied. A
 * private map is never a candidate: the visibility filter runs inside the query.
 */
async function findMindMapCandidateIds({
  request,
  search,
}: {
  request: MindMapIdentityRequest;
  search: TextSearch;
}): Promise<string[]> {
  const [maps, chapters] = await Promise.all([
    findRankedIds({
      document: MIND_MAP_DOCUMENT,
      filters: sql`mm.language = ${request.language}
        AND mm.visibility = 'public'
        AND mm.owner_id IS NULL
        AND mm.status = 'completed'
        AND mm.image_checked_at IS NOT NULL`,
      search,
    }),
    findRankedIds({
      document: CHAPTER_DOCUMENT,
      filters: adoptableChapterSql(request.language),
      search,
    }),
  ]);

  return [...maps, ...chapters];
}

/** Ids may name a public map or a chapter; each loads from its own table. */
export async function loadMindMapCandidates(
  ids: readonly string[],
): Promise<LibraryIdentityCandidate[]> {
  const [maps, chapters] = await Promise.all([
    prisma.orm.public.MindMap.where((row) => and(row.id.in([...ids]), row.visibility.eq("public")))
      .select("id", "scope", "title")
      .all(),
    prisma.orm.public.Chapter.where((row) => and(row.id.in([...ids]), row.visibility.eq("public")))
      .select("description", "id", "objectives", "title")
      .all(),
  ]);

  return [
    ...maps.map((map) => ({ id: map.id, item: { description: map.scope, title: map.title } })),
    ...chapters.map((chapter) => ({
      id: chapter.id,
      item: {
        description: chapter.description,
        objectives: listOf(chapter.objectives),
        title: chapter.title,
      },
    })),
  ];
}

export function getMindMapIdentitySearch(request: MindMapIdentityRequest): IdentityKindSearch {
  return {
    aiSubject: {
      item: { description: request.scope, title: request.title },
      kind: "mindMap",
      language: request.language,
    },
    baseTerms: [request.title],
    findCandidateIds: (search) => findMindMapCandidateIds({ request, search }),
    findExact: () => findExactMindMap(request),
    identityKey: getMindMapIdentityKey(request.title),
  };
}
