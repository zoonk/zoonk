import "server-only";
import { type MindMapStructure } from "@zoonk/ai/tasks/mind-maps/mind-map-schema";
import { type TransactionClient, db, tables } from "@zoonk/db";
import { SITE_URL } from "@zoonk/utils/url";
import {
  findPublicMindMapByKey,
  getMindMapIdentityKey,
} from "../library/identity/kinds/mind-map-identity";
import { EXAMPLE_MIND_MAP_VERSION } from "../mind-maps/example-mind-map";
import { pickSlug } from "../mind-maps/standalone-map-admission";
import { getRepairActor } from "./_utils/repair-actor";

export type ExampleMindMap = {
  key: string;
  language: string;
  /** A file Main serves from its own origin, such as `/marketing/mind-maps/en-atom.webp`. */
  picture: { height: number; path: string; width: number } | null;
  structure: MindMapStructure;
};

type ExampleMindMapSeed = {
  key: string;
  language: string;
  slug: string | null;
  status: "inserted" | "unchanged" | "wouldInsert";
};

type ExampleMindMapsResult =
  | { maps: ExampleMindMapSeed[]; status: "applied" | "preview" }
  | { status: "forbidden" | "missingScope" | "unauthorized" };

function toRow({ map, now, slug }: { map: ExampleMindMap; now: Date; slug: string }) {
  const { picture, structure } = map;
  const imageUrl = picture ? new URL(picture.path, SITE_URL).href : null;
  const identityKey = getMindMapIdentityKey(structure.title);

  return {
    generatedAt: now,
    identityKey,
    imageCheckedAt: picture ? now : null,
    imageHeight: picture?.height ?? null,
    imageUrl,
    imageWidth: picture?.width ?? null,
    language: map.language,
    listable: true,
    listedAt: now,
    normalizedTitle: identityKey,
    promptVersion: EXAMPLE_MIND_MAP_VERSION,
    scope: structure.centralIdea.replaceAll(/\s+/gu, " ").trim(),
    slug,
    status: "completed" as const,
    structure,
    thumbnailUrl: imageUrl,
    title: structure.title,
    visibility: "public" as const,
  };
}

function findExisting(map: ExampleMindMap, client?: TransactionClient) {
  return findPublicMindMapByKey(
    { identityKey: getMindMapIdentityKey(map.structure.title), language: map.language },
    client,
  );
}

async function previewMap(map: ExampleMindMap): Promise<ExampleMindMapSeed> {
  const existing = await findExisting(map);
  const { key, language } = map;

  if (existing) {
    return { key, language, slug: existing.slug, status: "unchanged" };
  }

  const slug = await pickSlug({ title: map.structure.title, transaction: db });
  return { key, language, slug, status: "wouldInsert" };
}

/** A map someone else inserted at the same moment counts as already there. */
function insertMap({ map, now }: { map: ExampleMindMap; now: Date }) {
  const { key, language } = map;

  return db.transaction(async (transaction): Promise<ExampleMindMapSeed> => {
    const existing = await findExisting(map, transaction);

    if (existing) {
      return { key, language, slug: existing.slug, status: "unchanged" };
    }

    const slug = await pickSlug({ title: map.structure.title, transaction });

    const count =
      (
        await transaction
          .insert(tables.mindMaps)
          .values(toRow({ map, now, slug }))
          .onConflictDoNothing()
      ).rowCount ?? 0;

    if (count === 0) {
      const raced = await findExisting(map, transaction);
      return { key, language, slug: raced?.slug ?? null, status: "unchanged" };
    }

    return { key, language, slug, status: "inserted" };
  });
}

/**
 * Inserts the marketing pages' example mind maps as public maps nobody owns, already listed, so
 * each example opens as a real map page and joins reuse. A map whose title already names a public
 * map in its language is left as it is, so running it again changes nothing. The pictures passed
 * the same word check when they were drawn. A preview writes nothing; applying needs the repair
 * scope.
 */
export async function seedExampleMindMaps({
  apply,
  maps,
}: {
  apply: boolean;
  maps: ExampleMindMap[];
}): Promise<ExampleMindMapsResult> {
  const { actor, audit } = await getRepairActor({
    apply,
    event: "staff.seed-example-mind-maps",
    target: { maps: maps.length },
  });

  if (actor.status !== "ready") {
    audit({ status: actor.status });
    return { status: actor.status };
  }

  if (!apply) {
    audit({ status: "preview" });
    return { maps: await Promise.all(maps.map((map) => previewMap(map))), status: "preview" };
  }

  const now = new Date();
  const seeded: ExampleMindMapSeed[] = [];

  for (const map of maps) {
    // oxlint-disable-next-line no-await-in-loop -- Each insert reads the slugs the one before took.
    seeded.push(await insertMap({ map, now }));
  }

  audit({ inserted: seeded.filter((map) => map.status === "inserted").length, status: "applied" });
  return { maps: seeded, status: "applied" };
}
