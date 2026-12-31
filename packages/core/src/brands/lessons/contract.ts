import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type PlayableLibraryLesson } from "../../lesson-player/playable-lesson";
import { type BrandSummary } from "../directory/contract";
import { MAX_ASK_WORDS } from "./ask-limits";
import { type CompanyCourse, companyCourseSchema } from "./company-course";

const MAX_LANGUAGE_LENGTH = 10;

export const MAX_COMPANY_SCREENS = 10;

export const nextCompanyLessonSchema = z
  .object({
    courseSlug: companyCourseSchema.shape.slug,
    lessonSlug: z
      .string()
      .nullable()
      .meta({ description: "Its address within its course, or null for a lesson by itself" }),
    title: z.string(),
  })
  .meta({
    description:
      "The lesson after this one: the next of its course, or after a lesson by itself, the product's next one. A course ends with none",
    id: "NextCompanyLesson",
  });

export type NextCompanyLesson = z.infer<typeof nextCompanyLessonSchema>;

export type CompanyLesson = {
  brand: BrandSummary;
  course: CompanyCourse;
  lesson: PlayableLibraryLesson;
  next: NextCompanyLesson | null;
};

export const lessonVisitInputSchema = z
  .object({
    embedded: z
      .boolean()
      .optional()
      .meta({
        description:
          "It plays inside another page, such as the company's help. It counts, and nobody is looked up",
      }),
    finished: z.boolean().optional().meta({ description: "They got to its last screen" }),
    opened: z.boolean().optional().meta({ description: "They pressed something in it" }),
    reached: z
      .array(uuidSchema())
      .max(MAX_COMPANY_SCREENS)
      .optional()
      .meta({ description: "The screens they got to since the last call, by id" }),
    wentOn: z
      .boolean()
      .optional()
      .meta({ description: "They pressed the button that opens the company's product" }),
  })
  .strict()
  .meta({
    description: "What just happened in a lesson. Send each thing once a visit, as it happens",
    id: "LessonVisitInput",
  });

export type LessonVisitInput = z.infer<typeof lessonVisitInputSchema>;

export const companyAskInputSchema = z
  .object({
    language: z
      .string()
      .min(1)
      .max(MAX_LANGUAGE_LENGTH)
      .meta({ description: "The language the page is read in" }),
    words: z
      .string()
      .trim()
      .min(1)
      .max(MAX_ASK_WORDS)
      .meta({ description: "What they want to know or do, in their own words" }),
  })
  .strict()
  .meta({ id: "CompanyAskInput" });

export type CompanyAskInput = z.infer<typeof companyAskInputSchema>;
