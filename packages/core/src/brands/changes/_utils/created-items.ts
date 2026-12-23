import { z } from "zod";
import { storedScreensSchema } from "../../../content-fixes/handlers/lesson-screens/schema";
import { type ReviewItem, type ReviewPart } from "./review-item";
import { type ReviewNames } from "./review-names";
import { lessonScreenItems, screenItem } from "./review-screens";

/** Ids the server chose, which no one reads. */
const ownIds = { id: z.string().optional(), skillId: z.string().optional() };

const lessonSchema = z.strictObject({
  ...ownIds,
  canDo: z.string().nullish(),
  description: z.string(),
  title: z.string(),
  written: storedScreensSchema.optional(),
});

const chapterSchema = z.strictObject({
  ...ownIds,
  description: z.string().optional(),
  lessons: z.array(lessonSchema),
  title: z.string(),
});

/** Strict, so a field added to what a company can create fails here until the approver sees it. */
const createdSchema = z.strictObject({
  ...ownIds,
  applicantsKnow: z.string().nullish(),
  applyUrl: z.string().optional(),
  audience: z.string().optional(),
  canDo: z.string().nullish(),
  chapterId: z.string().optional(),
  chapters: z.array(chapterSchema).optional(),
  content: z.json().optional(),
  context: z.string().optional(),
  courseId: z.string().optional(),
  customersKnow: z.string().nullish(),
  description: z.string().optional(),
  language: z.string().optional(),
  lessonId: z.string().optional(),
  lessons: z.array(lessonSchema).optional(),
  name: z.string().optional(),
  options: z
    .array(z.strictObject({ isCorrect: z.boolean(), reason: z.string(), text: z.string() }))
    .optional(),
  origin: z.string().optional(),
  place: z.string().optional(),
  productId: z.string().optional(),
  question: z.string().optional(),
  team: z.string().optional(),
  title: z.string().optional(),
  topic: z.string().optional(),
  url: z.string().optional(),
  website: z.string().optional(),
  written: storedScreensSchema.optional(),
});

function toOutline(
  { description, lessons, title }: z.infer<typeof chapterSchema>,
  names: ReviewNames,
) {
  return {
    description: description ?? null,
    kind: "outline" as const,
    lessons: lessons.map((lesson) => ({
      canDo: lesson.canDo ?? null,
      description: lesson.description,
      items: lesson.written ? lessonScreenItems(lesson.written, names) : [],
      screens: lesson.written?.after.screens.length ?? 0,
      title: lesson.title,
    })),
    title,
  };
}

/** Everything added, who can open it included: the approver has nothing else to read it in. */
export function createdItems(created: unknown, names: ReviewNames): ReviewItem[] {
  const row = createdSchema.parse(created);

  const fields: [ReviewPart, string | null | undefined][] = [
    ["course", row.courseId && names.titles.get(row.courseId)],
    ["chapter", row.chapterId && names.titles.get(row.chapterId)],
    ["lesson", row.lessonId && names.titles.get(row.lessonId)],
    ["audience", row.audience],
    ["description", row.description],
    ["customersKnow", row.customersKnow],
    ["applicantsKnow", row.applicantsKnow],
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
    ...(row.chapters ?? []).map((chapter) => toOutline(chapter, names)),
    ...(row.lessons
      ? [{ ...toOutline({ lessons: row.lessons, title: "" }, names), title: null }]
      : []),
    ...(row.written ? lessonScreenItems(row.written, names) : []),
    ...(row.options
      ? [
          screenItem({
            after: { context: row.context, options: row.options, question: row.question },
            before: null,
            names,
            pictures: { after: null, before: null },
            position: 1,
          }),
        ]
      : []),
  ];
}
