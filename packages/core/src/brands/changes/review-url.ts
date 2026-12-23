import { MAIN_URL } from "@zoonk/utils/url";

/** The one address where a company's changes are read and approved, whatever tool proposed them. */
export function getBrandReviewUrl(batchId: string): string {
  return new URL(`/approve/changes/${batchId}`, MAIN_URL).toString();
}
