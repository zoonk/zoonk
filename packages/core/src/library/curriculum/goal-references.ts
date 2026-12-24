import "server-only";
import { and, prisma, related } from "@zoonk/db";
import { listProductPageIds } from "../products/product-pages";

const MAX_REFERENCE_CHARACTERS = 30_000;
const MAX_REFERENCES = 3;

type ReferenceRequest = { goalId: string; ownMaterial: boolean; productId: string | null };

async function loadSources({ goalId, ownMaterial, productId }: ReferenceRequest) {
  if (productId) {
    const pageIds = await listProductPageIds((product) => product.id.eq(productId));

    return prisma.orm.public.Source.where((source) =>
      and(source.extractedText.isNotNull(), source.id.in(pageIds)),
    )
      .orderBy((source) => source.createdAt.asc())
      .limit(MAX_REFERENCES)
      .select("extractedText", "title")
      .all();
  }

  const links = await prisma.orm.public.GoalSource.where({ goalId })
    .where((link) =>
      link.source.some((source) =>
        and(
          source.extractedText.isNotNull(),
          ...(ownMaterial ? [] : [source.visibility.eq("public")]),
        ),
      ),
    )
    .orderBy((link) => link.createdAt.asc())
    .limit(MAX_REFERENCES)
    .select("sourceId")
    .include("source", (source) => source.select("extractedText", "title"))
    .all();

  return links.map((link) => related(link.source));
}

/**
 * A product goal's references are its product's official pages, which no learner row links. The
 * learner's uploads are references only once they make the goal's content private (`ownMaterial`):
 * one still being read would otherwise reach a shared plan's prompts.
 */
export async function listGoalReferences(
  input: ReferenceRequest,
): Promise<{ text: string; title: string }[]> {
  const sources = await loadSources(input);

  return sources.flatMap((source) =>
    source.extractedText
      ? [{ text: source.extractedText.slice(0, MAX_REFERENCE_CHARACTERS), title: source.title }]
      : [],
  );
}
