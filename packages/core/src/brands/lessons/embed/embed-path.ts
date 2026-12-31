import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";

/**
 * A lesson's address inside someone else's page, past its first `/`, as Next.js's configuration
 * takes it: the one place of ours that may be framed.
 *
 * @public
 */
export const EMBED_PLACE = String.raw`(?:${SUPPORTED_LOCALES.join("|")})/embed/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}`;

/** Next.js matches a path in any case, so this reads one in any case too. */
const EMBED_PATH = new RegExp(`^/${EMBED_PLACE}$`, "iu");

export function getEmbedPath({ language, lessonId }: { language: string; lessonId: string }) {
  return `/${language}/embed/${lessonId}`;
}

export function readEmbedPath(pathname: string): { language: string; lessonId: string } | null {
  const [, language, , lessonId] = pathname.toLowerCase().split("/");
  return EMBED_PATH.test(pathname) && language && lessonId ? { language, lessonId } : null;
}
