import "server-only";
import { type GeneratedItem } from "@zoonk/ai/tasks/items/item-schemas";
import { asc, db, foundRow } from "@zoonk/db";
import { type PrivateTo, toPrivateTo } from "../private-to";
import { type ImageAnalytics, type LibraryImageRequest } from "./_utils/draw-library-image";

type ImageRequest = NonNullable<Extract<GeneratedItem, { image: unknown }>["image"]>;

type ItemImageScope = PrivateTo & {
  category: string | null;
  context: string;
  textAllowed: boolean;
};

export function getItemImageRequest(item: GeneratedItem): ImageRequest | null {
  return "image" in item ? item.image : null;
}

function getQuestionText(item: GeneratedItem): string {
  const question = item.format === "trueFalse" ? item.statement : item.question;
  const context = "context" in item ? item.context : null;
  const options = item.format === "multipleChoice" ? item.options.map((option) => option.text) : [];

  return [context, question, ...options].filter(Boolean).join("\n");
}

export async function loadItemImageScope(skillId: string): Promise<ItemImageScope> {
  const skill = foundRow(
    await db.query.skills.findFirst({
      columns: {
        name: true,
        organizationId: true,
        ownerId: true,
        targetLanguage: true,
        visibility: true,
      },
      where: { id: skillId },
      with: {
        chapters: {
          columns: {},
          limit: 1,
          orderBy: { createdAt: "asc" },
          with: {
            chapter: {
              columns: { title: true },
              with: {
                homeCourse: {
                  columns: { title: true },
                  with: {
                    categories: {
                      columns: { category: true },
                      limit: 1,
                      orderBy: (row) => [asc(row.createdAt), asc(row.id)],
                    },
                  },
                },
              },
            },
          },
        },
      },
    }),
  );

  const chapter = skill.chapters[0]?.chapter;
  const course = chapter?.homeCourse;

  return {
    category: course?.categories[0]?.category ?? null,
    context: [course?.title, chapter?.title, skill.name].filter(Boolean).join(" › "),
    textAllowed: skill.targetLanguage === null,
    ...toPrivateTo(skill),
  };
}

/** Internal workflow bridge: the caller must check newly drawn pictures in the background. */
export function planItemImage({
  analytics,
  item,
  language,
  scope,
}: {
  analytics?: ImageAnalytics;
  item: GeneratedItem;
  language: string;
  scope: ItemImageScope;
}): LibraryImageRequest | null {
  const request = getItemImageRequest(item);

  if (!request) {
    return null;
  }

  return {
    ...scope,
    alt: request.alt,
    analytics,
    language,
    request: request.prompt,
    screenText: getQuestionText(item),
  };
}
