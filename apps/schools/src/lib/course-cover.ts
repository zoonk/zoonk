import { MAIN_URL } from "@zoonk/utils/url";

export type CourseCover = {
  /** One of the main site's own pictures, which are small already. */
  isOnMain: boolean;
  url: string;
};

/** A course's picture. The main site's own are kept as paths, which only open there. */
export function getCourseCover(imageUrl: string | null): CourseCover | null {
  if (!imageUrl) {
    return null;
  }

  const isOnMain = imageUrl.startsWith("/");
  return { isOnMain, url: isOnMain ? new URL(imageUrl, MAIN_URL).toString() : imageUrl };
}
