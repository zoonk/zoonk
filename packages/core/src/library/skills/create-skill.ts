import "server-only";
import {
  type ContentAudience,
  type CourseLevel,
  type Skill,
  type TransactionClient,
  prisma,
} from "@zoonk/db";
import { assertIdentityKeyScope } from "@zoonk/utils/identity-key";
import { normalizeString } from "@zoonk/utils/string";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getSkillCacheTag } from "../../cache/tags";
import {
  type LibraryProvenance,
  createOrFindByIdentity,
  toProvenanceData,
} from "../_utils/library-rows";
import { getContentCountryScope } from "../content-country";
import { type PrivateTo, getPrivateReaderId, toPrivateColumns } from "../private-to";

export type CreateSkillInput = PrivateTo & {
  audience?: ContentAudience | null;
  country?: string | null;
  identityKey: string;
  language: string;
  targetLanguage: string | null;
  name: string;
  description: string;
  example: string | null;
  level: CourseLevel | null;
  provenance: LibraryProvenance;
};

/** Internal workflow bridge: derive the owner from the authenticated public boundary. */
export async function createSkill(
  input: CreateSkillInput,
  sourceId?: string,
): Promise<{ created: boolean; skill: Skill }> {
  assertIdentityKeyScope({ key: input.identityKey, ownerId: getPrivateReaderId(input) });

  const { created, row } = await createOrFindByIdentity({
    create: () =>
      prisma.skill.create({
        data: {
          audience: input.audience ?? null,
          country: getContentCountryScope(input),
          description: input.description,
          example: input.example,
          id: sourceId,
          identityKey: input.identityKey,
          language: input.language,
          level: input.level,
          name: input.name,
          normalizedName: normalizeString(input.name),
          targetLanguage: input.targetLanguage,
          ...toPrivateColumns(input),
          ...toProvenanceData(input.provenance),
        },
      }),
    findExisting: () =>
      prisma.skill.findUnique({
        where: sourceId
          ? { id: sourceId, ownerId: input.ownerId }
          : { languageIdentity: { identityKey: input.identityKey, language: input.language } },
      }),
  });

  return { created, skill: row };
}

export async function addSkillsPrerequisites(
  bySkill: ReadonlyMap<string, readonly string[]>,
): Promise<void> {
  const links = [...bySkill].flatMap(([skillId, prerequisiteIds]) =>
    [...new Set(prerequisiteIds)]
      .filter((prerequisiteId) => prerequisiteId !== skillId)
      .map((prerequisiteId) => ({ prerequisiteId, skillId })),
  );

  if (links.length === 0) {
    return;
  }

  const skillIds = links.flatMap((link) => [link.skillId, link.prerequisiteId]);

  await prisma.$transaction(async (tx) => {
    // Two graphs that link the same skills, or a merge of one, wait here instead of deadlocking.
    await tx.$queryRaw`
      SELECT id FROM skills WHERE id = ANY(${skillIds}::uuid[]) ORDER BY id FOR NO KEY UPDATE
    `;

    await tx.skillPrerequisite.createMany({ data: links, skipDuplicates: true });
  });

  revalidateCacheTags([...new Set(links.map(({ skillId }) => getSkillCacheTag(skillId)))]);
}

export async function writeSkillsPrerequisites(
  tx: TransactionClient,
  {
    among,
    updates,
  }: { among: ReadonlySet<string>; updates: readonly { kept: string[]; skillId: string }[] },
): Promise<void> {
  await tx.skillPrerequisite.deleteMany({
    where: {
      NOT: { OR: updates.map(({ kept, skillId }) => ({ prerequisiteId: { in: kept }, skillId })) },
      prerequisiteId: { in: [...among] },
      skillId: { in: updates.map((update) => update.skillId) },
    },
  });

  await tx.skillPrerequisite.createMany({
    data: updates.flatMap(({ kept, skillId }) =>
      kept.map((prerequisiteId) => ({ prerequisiteId, skillId })),
    ),
    skipDuplicates: true,
  });
}
