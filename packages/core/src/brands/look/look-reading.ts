import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { companyLookSchema, fontFilesSchema, fontMetricsSchema } from "./look-contract";

/** What the apps ask the API, the only one with a browser to open a website in. */
export const lookQuestionSchema = z.strictObject({ organizationId: uuidSchema() });

/** One of its files, without where it's kept. */
const shownFileSchema = fontFilesSchema.element.pick({
  format: true,
  letters: true,
  weights: true,
});

const shownFontSchema = z.object({
  files: z.array(shownFileSchema),
  id: uuidSchema(),
  metrics: fontMetricsSchema,
  name: z.string(),
});

export const lookReadingSchema = z.discriminatedUnion("status", [
  z.object({ fonts: z.array(shownFontSchema), look: companyLookSchema, status: z.literal("read") }),
  /** The website refused us, shows a notice, or has nothing to read a look from. */
  z.object({ status: z.literal("unreadable") }),
]);

export type LookReading = z.infer<typeof lookReadingSchema>;
