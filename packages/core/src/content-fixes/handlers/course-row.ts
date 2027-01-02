import { AcademyCourseKind } from "@zoonk/db/enums";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { z } from "zod";
import { coverChoiceSchema } from "../../brands/lessons/cover-icons";
import { type FixScope } from "../_utils/fix-scope";
import { chapterRow, outlineText, outlineTitle } from "./company-outline-fields";
import { idSchema } from "./fix-handler";

export const MAX_CHAPTERS = 20;

export const courseWords = { language: z.enum(SUPPORTED_LOCALES), title: outlineTitle };

export const courseProductId = idSchema.meta({
  description: "The product it's about, from list_products",
});

/** A new course as it's stored, the page's or a team's. */
export const courseRow = z.strictObject({
  ...courseWords,
  audience: z.enum(["public", "team"]).default("public"),
  chapters: z.array(chapterRow).min(1),
  cover: coverChoiceSchema.optional(),
  description: outlineText,
  kind: z.enum(AcademyCourseKind).optional(),
  line: outlineText.optional(),
  needs: outlineText.optional(),
  originalId: idSchema.optional(),
  problemId: idSchema.optional(),
  productId: idSchema.optional(),
  /** At a company that trains its people: what this is another language of. */
  trainingId: idSchema.optional(),
  /** A course of the page that isn't whole, or that someone makes by hand and publishes once it is. */
  waits: z.boolean().optional(),
});

export type CourseRow = z.infer<typeof courseRow>;

export type Company = { allocated?: CourseRow; organizationId: string; scope: FixScope };
