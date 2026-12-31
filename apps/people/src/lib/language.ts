import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";

/** In a page's path when a visitor's browser asks for no language we have, as a crawler's: the person's own. */
export const OWN_LANGUAGE = "own";

const LANGUAGES = SUPPORTED_LOCALES.join("|");

/**
 * The first language of ours in `Accept-Language`, which browsers send in the visitor's order. Each
 * skipped one takes its own spaces and comma, so a long header has one way to be read.
 */
export const VISITOR_LANGUAGE = String.raw`(?:(?!\s*(?:${LANGUAGES})\b)[^,]*,)*\s*(?<lang>${LANGUAGES})\b.*`;
