import "server-only";
import { type Course, db } from "@zoonk/db";
import { cacheLife, cacheTag } from "next/cache";
import { getCourseCacheTag } from "../cache/tags";

export type KeptExamPage = { brandSlug: string; id: string; slug: string };

async function readExamPage(courseId: string): Promise<KeptExamPage | null> {
  "use cache";
  cacheLife("catalog");
  cacheTag(getCourseCacheTag(courseId));

  const page = await db.query.courses.findFirst({
    columns: { id: true, slug: true },
    where: { format: "exam", id: courseId },
    with: { organization: { columns: { slug: true } } },
  });

  return page?.organization
    ? { brandSlug: page.organization.slug, id: page.id, slug: page.slug }
    : null;
}

/**
 * The page an exam's other page leads to, since two that turned out to be one exam have one page.
 * Null for a page of its own, one listed as its language's course included.
 */
export async function findKeptExamPage({
  format,
  listedAsId,
}: Pick<Course, "format" | "listedAsId">): Promise<KeptExamPage | null> {
  return format === "exam" && listedAsId ? readExamPage(listedAsId) : null;
}
