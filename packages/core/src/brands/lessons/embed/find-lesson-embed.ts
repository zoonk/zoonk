import "server-only";
import { escapeHtml } from "@zoonk/utils/escape-html";
import { siteUrl } from "../../sites/site-url";
import { getEmbedPath } from "./embed-path";
import { findPublicLesson } from "./find-public-lesson";

const STYLE = "display:block;width:100%;height:clamp(400px,65svh,500px);border:0";

export type LessonEmbed = {
  /** What a company pastes where the lesson should play. */
  html: string;
  /** For a site builder that takes only an address. */
  src: string;
};

/**
 * What puts a lesson inside any page. It names the company's zoonk.app address, which never stops
 * answering, as its own domain does when a plan ends. Null while nobody else can open the lesson.
 */
export async function findLessonEmbed(place: {
  lessonId: string;
  organizationId: string;
}): Promise<LessonEmbed | null> {
  const lesson = await findPublicLesson(place);

  if (!lesson) {
    return null;
  }

  const { language, slug, title } = lesson;
  const src = siteUrl({ path: getEmbedPath({ language, lessonId: place.lessonId }), slug });

  return {
    html: `<iframe src="${escapeHtml(src)}" title="${escapeHtml(title)}" loading="lazy" width="100%" height="480" style="${STYLE}"></iframe>`,
    src,
  };
}
