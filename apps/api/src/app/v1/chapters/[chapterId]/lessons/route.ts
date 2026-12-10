import { errors } from "@/lib/api-errors";
import { withApiErrorBoundary } from "@/lib/api-handler";
import { toChapterLessons } from "@/lib/catalog-responses";
import { readChapterContext } from "@/lib/chapter-context";
import { listCatalogChapterLessons } from "@zoonk/core/catalog/chapter-lessons";
import { NextResponse } from "next/server";

async function listChapterLessonResources(
  request: Request,
  context: RouteContext<"/v1/chapters/[chapterId]/lessons">,
) {
  const parsed = await readChapterContext({ context, request });

  const chapterLessons = await listCatalogChapterLessons(parsed);

  if (!chapterLessons) {
    return errors.notFound("Chapter not found");
  }

  return NextResponse.json({ data: toChapterLessons(chapterLessons) });
}

export const GET = withApiErrorBoundary(
  "/v1/chapters/[chapterId]/lessons",
  listChapterLessonResources,
);
