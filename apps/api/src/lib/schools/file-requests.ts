import { papersToPrintSchema } from "@zoonk/core/schools/marks/papers-to-print";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

export const messageVoiceRequestSchema = z.strictObject({ deliveryId: uuidSchema() });

/** Classes' for whoever teaches them, or one child's for their family. */
export const papersRequestSchema = z.union([
  papersToPrintSchema.omit({ schoolId: true }).meta({ id: "ClassPapers" }),
  z.strictObject({ personId: uuidSchema() }).meta({ id: "ChildPaper" }),
]);
