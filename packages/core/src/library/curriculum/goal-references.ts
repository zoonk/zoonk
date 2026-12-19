import "server-only";
import { prisma } from "@zoonk/db";
import { listProductPageIds } from "../products/product-pages";

const MAX_REFERENCE_CHARACTERS = 30_000;
const MAX_REFERENCES = 3;

const REFERENCE_SELECT = { extractedText: true, title: true } as const;

type ReferenceRequest = { goalId: string; ownMaterial: boolean; productId: string | null };

async function loadSources({ goalId, ownMaterial, productId }: ReferenceRequest) {
  if (productId) {
    const pageIds = await listProductPageIds({ id: productId });

    return prisma.source.findMany({
      orderBy: { createdAt: "asc" },
      select: REFERENCE_SELECT,
      take: MAX_REFERENCES,
      where: { extractedText: { not: null }, id: { in: pageIds } },
    });
  }

  return prisma.goalSource
    .findMany({
      orderBy: { createdAt: "asc" },
      select: { source: { select: REFERENCE_SELECT } },
      take: MAX_REFERENCES,
      where: {
        goalId,
        source: { extractedText: { not: null }, ...(!ownMaterial && { visibility: "public" }) },
      },
    })
    .then((linked) => linked.map(({ source }) => source));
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
