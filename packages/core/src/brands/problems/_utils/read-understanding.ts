import { type BrandUnderstanding, brandUnderstandingSchema } from "../brand-request-contract";

export function readBrandUnderstanding(value: unknown): BrandUnderstanding | null {
  return brandUnderstandingSchema.safeParse(value).data ?? null;
}
