import "server-only";
import { isUuid } from "@zoonk/utils/uuid";
import { cacheLife, cacheTag } from "next/cache";
import { siteTag } from "../../../cache/tags";
import { getLoadedPlayableLesson } from "../../../lesson-player/get-playable-library-lesson";
import { type PlayableLibraryLesson } from "../../../lesson-player/playable-lesson";
import { findPublicLesson } from "./find-public-lesson";

/** A lesson by its id, as it plays inside another page. Null once the company's page has no such lesson. */
export async function getEmbeddedLesson({
  lessonId,
  organizationId,
}: {
  lessonId: string;
  organizationId: string;
}): Promise<PlayableLibraryLesson | null> {
  "use cache";
  cacheLife("catalog");
  cacheTag(siteTag(organizationId));

  const found = isUuid(lessonId) ? await findPublicLesson({ lessonId, organizationId }) : null;
  const loaded = found && (await getLoadedPlayableLesson(lessonId));

  return loaded?.result.status === "ready"
    ? { ...loaded.result.lesson, title: found?.title ?? loaded.result.lesson.title }
    : null;
}
