import "server-only";
import { type ContentFixUnit, prisma } from "@zoonk/db";
import { collectJsonStrings } from "@zoonk/utils/json";
import { isUuid } from "@zoonk/utils/uuid";
import { type StoredChange } from "../../../content-fixes/contract";

export type ReviewPicture = { alt: string | null; url: string };

export type ReviewNames = {
  /** The pictures drawn for this change, by the key its screens ask for them with. */
  drawn?: ReadonlyMap<string, ReviewPicture>;
  /** What a practice question asks, for a change that only names it. */
  questions: ReadonlyMap<string, unknown>;
  pictures: ReadonlyMap<string, ReviewPicture>;
  screens: ReadonlyMap<string, { mediaAssetId: string | null; position: number }>;
  titles: ReadonlyMap<string, string>;
};

/** Every name and picture the changes refer to, read among the company's own rows only. */
export async function loadReviewNames({
  changes,
  organizationId,
  units,
}: {
  changes: readonly StoredChange[];
  organizationId: string;
  units: readonly { unit: ContentFixUnit; unitId: string }[];
}): Promise<ReviewNames> {
  const ids = [
    ...new Set([
      ...units.map(({ unitId }) => unitId),
      ...collectJsonStrings(changes).filter((text) => isUuid(text)),
    ]),
  ];

  const where = { id: { in: ids } };
  const own = { ...where, organizationId };

  const [
    courses,
    chapters,
    lessons,
    products,
    documents,
    openings,
    problems,
    steps,
    pictures,
    items,
    sources,
  ] = await Promise.all([
    prisma.course.findMany({ select: { id: true, title: true }, where: own }),
    prisma.chapter.findMany({ select: { id: true, title: true }, where: own }),
    prisma.lesson.findMany({ select: { id: true, title: true }, where: own }),
    prisma.product.findMany({ select: { id: true, name: true }, where: own }),
    prisma.brandDocument.findMany({ select: { id: true, title: true }, where: own }),
    prisma.brandOpening.findMany({ select: { id: true, title: true }, where: own }),
    prisma.brandProblem.findMany({ select: { id: true, title: true }, where: own }),
    prisma.step.findMany({
      select: { id: true, mediaAssetId: true, position: true },
      where: { ...where, lesson: { organizationId } },
    }),
    prisma.mediaAsset.findMany({ select: { alt: true, id: true, url: true }, where }),
    prisma.item.findMany({ select: { content: true, id: true }, where: own }),
    prisma.source.findMany({
      select: { id: true, title: true },
      where: { ...where, ownerId: null },
    }),
  ]);

  const stepPictures = steps.flatMap((step) => step.mediaAssetId ?? []);

  const shown =
    stepPictures.length > 0
      ? await prisma.mediaAsset.findMany({
          select: { alt: true, id: true, url: true },
          where: { id: { in: stepPictures } },
        })
      : [];

  return {
    pictures: new Map([...pictures, ...shown].map(({ alt, id, url }) => [id, { alt, url }])),
    questions: new Map(items.map(({ content, id }) => [id, content])),
    screens: new Map(steps.map(({ id, ...step }) => [id, step])),
    titles: new Map([
      ...[
        ...courses,
        ...chapters,
        ...lessons,
        ...documents,
        ...openings,
        ...problems,
        ...sources,
      ].map((row): [string, string] => [row.id, row.title]),
      ...products.map((row): [string, string] => [row.id, row.name]),
    ]),
  };
}
