import { type CompanyAsk } from "@zoonk/core/brands/lessons/get-company-ask";
import { type BrandRequest } from "./openapi/schemas/brand-requests";

/**
 * What someone sent a company, as the apps in the stores draw a request the company can't help with:
 * its words, a way to change them and one to learn it on Zoonk.
 */
export function toStoreRequest(ask: CompanyAsk): BrandRequest {
  return {
    ...ask,
    answer: null,
    fileLine: null,
    files: [],
    generationId: null,
    goalId: null,
    need: null,
    products: [],
    status: "beyond",
  };
}
