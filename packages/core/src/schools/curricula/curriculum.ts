import { z } from "zod";
import { getTopicTitle } from "./topic-title";

/**
 * May we show the publisher's words? `own-words` shows our short title, the code and a link;
 * `this-school` is a school's own file, which nobody else ever sees.
 */
const TEXT_USE = ["own-words", "show", "this-school"] as const;

/** A set of official statements, in the shape of the CASE standard: https://www.imsglobal.org/case */
export const curriculumFrameworkSchema = z.strictObject({
  credit: z.string().nullable().describe("The line its license asks us to show"),
  id: z.string().min(1).describe("The publisher's own id"),
  isExam: z
    .boolean()
    .optional()
    .describe("What an official exam asks, by a curriculum's codes. Nobody teaches from it"),
  language: z.string().min(2),
  license: z.url().nullable(),
  name: z.string().min(1),
  place: z.string().nullable().describe("ISO 3166 code; null for one that belongs to no country"),
  publisher: z.string().min(1),
  source: z.url().nullable(),
  textUse: z.enum(TEXT_USE),
  validFrom: z.iso.date().nullable(),
  validTo: z.iso.date().nullable(),
  version: z.string().min(1),
});
export type CurriculumFramework = z.infer<typeof curriculumFrameworkSchema>;

export const curriculumItemSchema = z.strictObject({
  code: z.string().nullable().describe("Never unique alone: grades and subjects repeat them"),
  covers: z
    .array(z.string())
    .optional()
    .describe("For an exam's: the publisher's ids of the curriculum's items it asks about"),
  grades: z.array(z.string()).describe("Grade keys of the place"),
  id: z.string().min(1).describe("The publisher's own id, which stays the same when it's updated"),
  isWriting: z.boolean().optional().describe("Its list puts it among what students write"),
  kind: z.string().describe("The publisher's word for this kind of item"),
  order: z.int().nonnegative(),
  otherCodes: z.array(z.string()),
  parent: z.string().nullable(),
  picture: z.string().optional().describe("The library's name for the picture it wears"),
  replacedBy: z.string().nullable(),
  shortTitle: z.string().nullable().describe("Ours, so it can always be shown"),
  subjects: z.array(z.string()).describe("Subject keys of the place"),
  teachable: z.boolean().describe("False for the headings items sit under"),
  text: z.string().min(1),
});
export type CurriculumItem = z.infer<typeof curriculumItemSchema>;

export type Curriculum = { framework: CurriculumFramework; items: CurriculumItem[] };

type ShownItem = { code: string | null; link: string | null; text: string | null; title: string };

/** The only words of an item a screen may show, by what its license allows. */
export function showCurriculumItem({
  framework,
  item,
}: {
  framework: Pick<CurriculumFramework, "source" | "textUse">;
  item: Pick<CurriculumItem, "code" | "shortTitle" | "text">;
}): ShownItem {
  const hidesText = framework.textUse === "own-words";

  return {
    code: item.code,
    link: framework.source,
    text: hidesText ? null : item.text,
    title: getTopicTitle({ ...item, hidesText }),
  };
}
