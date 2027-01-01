import { OpeningSection } from "@zoonk/db/enums";
import { z } from "zod";
import { storedScreensSchema } from "../../../content-fixes/handlers/lesson-screens/schema";
import { newProductWords } from "../../../content-fixes/handlers/product-words";
import { coverItem } from "./cover-item";
import { type ReviewItem, type ReviewPart } from "./review-item";
import { type ReviewNames } from "./review-names";
import { lessonScreenItems } from "./review-screens";

/** Ids the server chose, which no one reads. */
const ownIds = { id: z.string().optional(), skillId: z.string().optional() };

const lessonSchema = z.strictObject({
  ...ownIds,
  canDo: z.string().nullish(),
  description: z.string(),
  /** What it says in another language, which its course's "original" tells. */
  originalId: z.string().optional(),
  title: z.string(),
  written: storedScreensSchema.optional(),
});

const pickedSchema = z.array(z.object({ id: z.string(), position: z.number() }));

const chapterSchema = z.strictObject({
  ...ownIds,
  description: z.string().optional(),
  lessons: z.array(lessonSchema),
  originalId: z.string().optional(),
  picked: pickedSchema.optional(),
  title: z.string(),
});

/** Strict, so a field added to what a company can create fails here until the approver sees it. */
const createdSchema = z.strictObject({
  ...ownIds,
  about: z.array(z.string()).optional(),
  applicantsKnow: z.string().nullish(),
  applyUrl: z.string().optional(),
  asks: z.array(z.string()).optional(),
  audience: z.string().optional(),
  canDo: z.string().nullish(),
  chapterId: z.string().optional(),
  chapters: z.array(chapterSchema).optional(),
  closesOn: z.string().nullish(),
  company: z.array(z.string()).optional(),
  courseId: z.string().optional(),
  cover: z.string().optional(),
  customersKnow: z.string().nullish(),
  description: z.string().optional(),
  does: z.array(z.string()).optional(),
  employment: z.string().nullish(),
  /** Which shape it was sent in, for our server alone. */
  isPage: z.boolean().optional(),
  kind: z.string().optional(),
  language: z.string().optional(),
  lessons: z.array(lessonSchema).optional(),
  line: z.string().optional(),
  name: z.string().optional(),
  needs: z.string().optional(),
  offers: z.array(z.string()).optional(),
  origin: z.string().optional(),
  originalId: z.string().optional(),
  pay: z.string().nullish(),
  payCurrency: z.string().nullish(),
  payMax: z.number().nullish(),
  payMin: z.number().nullish(),
  payPeriod: z.string().nullish(),
  picked: pickedSchema.optional(),
  place: z.string().optional(),
  plus: z.array(z.string()).optional(),
  postedOn: z.string().nullish(),
  problemId: z.string().optional(),
  productId: z.string().optional(),
  productIds: z.array(z.string()).optional(),
  steps: z.array(z.string()).optional(),
  team: z.string().optional(),
  title: z.string().optional(),
  topic: z.string().optional(),
  url: z.string().optional(),
  /** Not on the page until someone publishes it, which is another change. */
  waits: z.boolean().optional(),
  website: z.string().optional(),
  words: newProductWords.optional(),
  workMode: z.string().nullish(),
  written: storedScreensSchema.optional(),
});

/** What a posting says, section by section, and the products it's about. */
function toLists(row: z.infer<typeof createdSchema>, names: ReviewNames): ReviewItem[] {
  const products = (row.productIds ?? []).flatMap((id) => names.titles.get(id) ?? []);

  return [
    ...Object.values(OpeningSection).map((of) => ({ after: row[of] ?? [], of })),
    { after: products, of: "products" as const },
  ].flatMap(({ after, of }) => (after.length > 0 ? [{ after, before: [], kind: "list", of }] : []));
}

function toOutline(
  { description, lessons, picked = [], title }: z.infer<typeof chapterSchema>,
  { isPage, names }: { isPage: boolean; names: ReviewNames },
) {
  const written = lessons.map((lesson) => ({
    canDo: lesson.canDo ?? null,
    // Nobody reads what a page's part covers: it says its title again.
    description: isPage ? "" : lesson.description,
    items: lesson.written ? lessonScreenItems(lesson.written, names, isPage) : [],
    screens: lesson.written?.after.screens.length ?? 0,
    title: lesson.title,
  }));

  return {
    description: isPage ? null : (description ?? null),
    kind: "outline" as const,
    lessons: picked
      .toSorted((one, other) => one.position - other.position)
      .reduce(
        (all, { id, position }) =>
          all.toSpliced(position, 0, {
            canDo: null,
            description: "",
            items: [],
            screens: 0,
            title: names.titles.get(id) ?? "",
          }),
        written,
      ),
    title,
  };
}

/** A lesson on the page is one thing to whoever reads it: its name, who it's for and its screens. */
function readPageLesson({ chapters = [], kind, waits }: z.infer<typeof createdSchema>) {
  const [lesson, another] = kind ? chapters.flatMap(({ lessons }) => lessons) : [];
  const isCourse = another !== undefined || waits || chapters.some(({ picked }) => picked);
  return isCourse ? null : (lesson?.written ?? null);
}

/** Everything added, who can open it included: the approver has nothing else to read it in. */
export function createdItems(created: unknown, names: ReviewNames): ReviewItem[] {
  const row = createdSchema.parse(created);
  const pageLesson = readPageLesson(row);
  const isPage = Boolean(row.kind ?? row.isPage) || names.onPage.has(row.chapterId ?? "");

  const fields: [ReviewPart, string | null | undefined][] = [
    ["course", row.courseId && names.titles.get(row.courseId)],
    ["chapter", row.chapterId && names.titles.get(row.chapterId)],
    ["product", row.productId && names.titles.get(row.productId)],
    ["kind", row.kind],
    ["audience", row.kind ? null : row.audience],
    ["description", isPage ? null : row.description],
    ["line", row.line],
    ["needs", row.needs],
    ["customersKnow", row.customersKnow],
    ["applicantsKnow", row.applicantsKnow],
    ["canDo", row.canDo],
    ["language", row.language],
    ["original", row.originalId && names.titles.get(row.originalId)],
    ["problem", row.problemId && names.titles.get(row.problemId)],
    ["topic", row.topic],
    ["origin", row.origin],
    ["website", row.website ?? row.url],
    ["applyUrl", row.applyUrl],
    ["place", row.place],
    ["team", row.team],
    ["workMode", row.workMode],
    ["employment", row.employment],
    ["pay", row.pay],
    ["payMin", row.payMin?.toString()],
    ["payMax", row.payMax?.toString()],
    ["payCurrency", row.payCurrency],
    ["payPeriod", row.payPeriod],
    ["postedOn", row.postedOn],
    ["closesOn", row.closesOn],
    ...Object.entries(row.words ?? {}).flatMap(
      ([language, { line }]): [ReviewPart, string | null][] => [
        ["language", language],
        ["line", line],
      ],
    ),
  ];

  return [
    { change: "created", kind: "presence" },
    ...(row.cover ? [coverItem({ after: row.cover, before: null })] : []),
    ...fields.flatMap(([part, after]): ReviewItem[] =>
      after ? [{ after, before: null, kind: "field", part }] : [],
    ),
    ...toLists(row, names),
    ...(pageLesson
      ? lessonScreenItems(pageLesson, names, isPage)
      : (row.chapters ?? []).map((chapter) => toOutline(chapter, { isPage, names }))),
    ...(row.lessons
      ? [
          {
            ...toOutline(
              { lessons: row.lessons, picked: row.picked, title: "" },
              { isPage, names },
            ),
            title: null,
          },
        ]
      : []),
    ...(row.written ? lessonScreenItems(row.written, names, isPage) : []),
  ];
}
