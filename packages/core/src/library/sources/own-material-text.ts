import "server-only";
import { prisma } from "@zoonk/db";
import { formatMaterialPages, selectMaterialPages, toMaterialPages } from "./material-pages";
import { followSourceRedirects } from "./own-sources";
import { MATERIAL_SOURCE, toReadableMaterial } from "./readable-material";

/**
 * Internal: the ids were checked as the learner's own when their request was made. The pages most
 * about `query` that fit one prompt, or null when nothing readable is left.
 */
export async function loadOwnMaterialText({
  query,
  sourceIds,
}: {
  query: string;
  sourceIds: readonly string[];
}): Promise<string | null> {
  const ids = await followSourceRedirects(sourceIds);

  const sources = await prisma.orm.public.Source.where((source) => source.id.in(ids))
    .select(...MATERIAL_SOURCE)
    .all();

  const pages = selectMaterialPages({ pages: toMaterialPages(toReadableMaterial(sources)), query });

  return pages.length > 0 ? formatMaterialPages(pages) : null;
}
