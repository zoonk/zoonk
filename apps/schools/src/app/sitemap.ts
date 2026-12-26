import { getCodeUrl, listPages } from "@/lib/alternates";
import { listPublicCodes } from "@zoonk/core/schools/library/public-codes";
import { type MetadataRoute } from "next";

/** Every public page in every language, and each written code in its curriculum's own. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const codes = await listPublicCodes();

  return [...listPages(), ...codes.map((code) => ({ url: getCodeUrl(code) }))];
}
