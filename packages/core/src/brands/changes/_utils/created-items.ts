import { z } from "zod";
import { type ReviewItem, type ReviewPart } from "./review-items";
import { type ReviewNames } from "./review-names";

const lessonSchema = z.object({
  canDo: z.string().nullish(),
  description: z.string(),
  title: z.string(),
});

const chapterSchema = z.object({
  description: z.string().optional(),
  lessons: z.array(lessonSchema),
  title: z.string(),
});

const createdSchema = z.object({
  applyUrl: z.string().optional(),
  audience: z.string().optional(),
  canDo: z.string().nullish(),
  chapters: z.array(chapterSchema).optional(),
  description: z.string().optional(),
  language: z.string().optional(),
  lessons: z.array(lessonSchema).optional(),
  origin: z.string().optional(),
  place: z.string().optional(),
  productId: z.string().optional(),
  team: z.string().optional(),
  topic: z.string().optional(),
  url: z.string().optional(),
  website: z.string().optional(),
});

function toOutline({ description, lessons, title }: z.infer<typeof chapterSchema>) {
  return {
    description: description ?? null,
    kind: "outline" as const,
    lessons: lessons.map((lesson) => ({ ...lesson, canDo: lesson.canDo ?? null })),
    title,
  };
}

/** Everything added, who can open it included: the approver has nothing else to read it in. */
export function createdItems(created: unknown, names: ReviewNames): ReviewItem[] {
  const row = createdSchema.parse(created);

  const fields: [ReviewPart, string | null | undefined][] = [
    ["audience", row.audience],
    ["description", row.description],
    ["canDo", row.canDo],
    ["language", row.language],
    ["product", row.productId && names.titles.get(row.productId)],
    ["topic", row.topic],
    ["origin", row.origin],
    ["website", row.website ?? row.url],
    ["applyUrl", row.applyUrl],
    ["place", row.place],
    ["team", row.team],
  ];

  return [
    { change: "created", kind: "presence" },
    ...fields.flatMap(([part, after]): ReviewItem[] =>
      after ? [{ after, before: null, kind: "field", part }] : [],
    ),
    ...(row.chapters ?? []).map((chapter) => toOutline(chapter)),
    ...(row.lessons ? [{ ...toOutline({ lessons: row.lessons, title: "" }), title: null }] : []),
  ];
}
