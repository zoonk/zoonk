import { listOwnMindMaps } from "@zoonk/core/mind-maps/own-mind-maps";

/** The learner's own row for a public map they saved, which removing it takes; null when they haven't. */
export async function findSavedMapId(slug: string): Promise<string | null> {
  const result = await listOwnMindMaps();

  if (result.status !== "ready") {
    return null;
  }

  return result.mindMaps.find((map) => map.slug === slug)?.id ?? null;
}
