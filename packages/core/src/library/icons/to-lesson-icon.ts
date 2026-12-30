import { MAIN_URL } from "@zoonk/utils/url";
import { type LessonIcon } from "./lesson-icon-contract";

/** The seed's pictures are files in Main, whose address only Main's own pages could complete. */
export function toLessonIcon({
  smallUrl,
  url,
}: {
  smallUrl: string | null;
  url: string | null;
}): LessonIcon | null {
  return smallUrl && url
    ? { smallUrl: new URL(smallUrl, MAIN_URL).toString(), url: new URL(url, MAIN_URL).toString() }
    : null;
}
