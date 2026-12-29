import { SATORI_TITLE_WEIGHT } from "@zoonk/core/images/satori-fonts";

const REGULAR_WEIGHT = 400;

const GEIST_DRAWS =
  /^[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Common}\p{Script=Inherited}]*$/u;

/**
 * A script Geist doesn't draw falls back to a font that comes in one weight, so a title with any of
 * it is regular throughout: a bold "?" after regular Korean reads as a mistake.
 */
export function getOpenGraphTitleWeight(title: string): number {
  return GEIST_DRAWS.test(title) ? SATORI_TITLE_WEIGHT : REGULAR_WEIGHT;
}
