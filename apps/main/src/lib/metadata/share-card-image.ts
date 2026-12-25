import { getCourseHref } from "@zoonk/learner-web/data/courses/course-href";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";

export const SHARE_CARD_SIZE = { height: 630, width: 1200 };

/**
 * Draws a card in a quarter of the time `next/og` takes by default. Only for a card whose every
 * picture is a file of ours: sharp hands an SVG someone uploaded to native code.
 */
export const OWN_PICTURES_RENDERER = "sharp";

/**
 * A page links its share card instead of using Next's `opengraph-image` file: every page under that
 * file imports it for its metadata, so the card's renderer, its fonts and sharp would ship in the
 * function that serves every page.
 */
export function getShareCardImage({
  alt,
  href,
  locale,
}: {
  alt: string;
  href: string;
  locale: string;
}) {
  return { ...SHARE_CARD_SIZE, alt, type: "image/png", url: getPathname({ href, locale }) };
}

/** A public page with a card of its own is served its card at `/share-card` + its path (`page-opengraph-image`). */
export function getPageShareCardImage({
  alt,
  href,
  locale,
}: {
  alt: string;
  href: string;
  locale: string;
}) {
  return { images: [getShareCardImage({ alt, href: `/share-card${href}`, locale })] };
}

/** Its chapters and lessons show the course's card, under the course's own language: one card per course. */
export function getCourseShareCardImage({
  course,
  params,
}: {
  course: { language: string; title: string };
  params: { brandSlug: string; courseSlug: string };
}) {
  return getShareCardImage({
    alt: course.title,
    href: `${getCourseHref(params)}/share-card`,
    locale: getSupportedLocaleFromLanguage(course.language),
  });
}
