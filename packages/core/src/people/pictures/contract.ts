import { z } from "zod";

export const pagePictureInputSchema = z
  .object({
    pathname: z
      .string()
      .min(1)
      .meta({ description: "The uploaded picture's pathname, a JPEG, PNG or WebP" }),
  })
  .strict()
  .meta({ id: "PagePictureInput" });
