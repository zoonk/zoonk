import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

export const catalogSearchQuerySchema = z
  .object({
    language: z
      .string()
      .min(2)
      .meta({ description: "Catalog language code", examples: ["en"] }),
    query: z.string().trim().min(1).meta({ description: "Search query" }),
  })
  .meta({ id: "CatalogSearchQuery" });

export const catalogSearchResponseSchema = z
  .object({
    brands: z
      .array(z.object({ id: uuidSchema(), name: z.string(), slug: z.string() }))
      .meta({ description: "Brands whose name matches, for GET /brands/{brandSlug}" }),
    chapters: z.array(
      z.object({
        courseId: uuidSchema(),
        courseSlug: z.string(),
        courseTitle: z.string(),
        description: z.string(),
        id: uuidSchema(),
        language: z.string(),
        organizationSlug: z.string(),
        slug: z.string(),
        title: z.string(),
      }),
    ),
    courses: z.array(
      z.object({
        description: z.string().nullable(),
        id: uuidSchema(),
        imageUrl: z.string().nullable(),
        language: z.string(),
        organizationSlug: z.string(),
        slug: z.string(),
        targetLanguage: z
          .string()
          .nullable()
          .meta({ description: "The language a language course teaches; null for other courses" }),
        title: z.string(),
      }),
    ),
    products: z
      .array(
        z.object({
          brandName: z.string(),
          brandSlug: z.string(),
          id: uuidSchema(),
          name: z.string(),
          slug: z.string(),
        }),
      )
      .meta({
        description:
          "What those brands and others make, by its own name, for GET /brands/{brandSlug}/products/{productSlug}",
      }),
  })
  .meta({ id: "CatalogSearchResponse" });
