import "server-only";
import { db } from "@zoonk/db";
import { listProductPageIds } from "../products/product-pages";

const MAX_REFERENCE_CHARACTERS = 30_000;
const MAX_REFERENCES = 3;

const REFERENCE_SELECT = { columns: { extractedText: true, title: true } } as const;

type ReferenceRequest = { goalId: string; ownMaterial: boolean; productId: string | null };

async function loadSources({ goalId, ownMaterial, productId }: ReferenceRequest) {
  if (productId) {
    const pageIds = await listProductPageIds({ id: productId });

    return db.query.sources.findMany({
      ...REFERENCE_SELECT,
      limit: MAX_REFERENCES,
      orderBy: { createdAt: "asc" },
      where: { extractedText: { isNotNull: true }, id: { in: [...pageIds] } },
    });
  }

  return db.query.goalSources
    .findMany({
      columns: {},
      limit: MAX_REFERENCES,
      orderBy: { createdAt: "asc" },
      where: {
        goalId,
        source: {
          extractedText: { isNotNull: true },
          ...(!ownMaterial && { visibility: "public" }),
        },
      },
      with: { source: { ...REFERENCE_SELECT } },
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
