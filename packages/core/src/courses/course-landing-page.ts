import { z } from "zod";

const courseLandingPageContentSchema = z.object({
  audience: z.array(z.string()),
  outcomes: z.array(z.string()),
  valueProposition: z.string(),
});

export type CourseLandingPageContent = z.infer<typeof courseLandingPageContentSchema>;

const courseSearchSchema = z.object({
  search: z.object({ description: z.string().min(1), title: z.string().min(1) }),
});

export type CourseSearchText = z.infer<typeof courseSearchSchema>["search"];

/** The page's title and description in search results; null for a page written before it had them. */
export function parseCourseSearchText(value: unknown): CourseSearchText | null {
  return courseSearchSchema.safeParse(value).data?.search ?? null;
}

/** Returns null for invalid stored content; the storage contract is independent of generation schemas. */
export function parseCourseLandingPageContent(value: unknown): CourseLandingPageContent | null {
  const result = courseLandingPageContentSchema.safeParse(value);
  return result.success ? result.data : null;
}

export function getCoursePromise({
  description,
  landingPage,
}: {
  description: string | null;
  landingPage: unknown;
}): string | null {
  return parseCourseLandingPageContent(landingPage)?.valueProposition || description;
}
