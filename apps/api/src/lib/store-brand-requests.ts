import { type getOldRequest } from "@zoonk/core/brands/lessons/old-app-request";
import { type BrandRequest } from "./openapi/schemas/brand-requests";

type OldRequest = Extract<
  Awaited<ReturnType<typeof getOldRequest>>,
  { status: "ready" }
>["request"];

/** As the apps in the stores draw it: its words, a way to change them and one to learn it on Zoonk. */
export function toStoreRequest({ brand, id, language, words }: OldRequest): BrandRequest {
  const { color, domain, logo, name, slug } = brand;

  return {
    answer: null,
    company: { color, domain, logo, name, slug },
    fileLine: null,
    files: [],
    generationId: null,
    goalId: null,
    id,
    language,
    need: null,
    products: [],
    status: "beyond",
    words,
  };
}
