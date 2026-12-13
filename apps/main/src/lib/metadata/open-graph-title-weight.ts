import { FONT_WEIGHTS } from "@/lib/certificates/certificate-spec";

const REGULAR_WEIGHT = 400;

const GEIST_DRAWS =
  /^[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Common}\p{Script=Inherited}]*$/u;

/**
 * A script Geist doesn't draw falls back to a font that comes in one weight, so a title with any of
 * it is regular throughout: a bold "?" after regular Korean reads as a mistake.
 */
export function getOpenGraphTitleWeight(
  title: string,
  weight: number = FONT_WEIGHTS.brand,
): number {
  return GEIST_DRAWS.test(title) ? weight : REGULAR_WEIGHT;
}
