import { DOC_SLUGS, getDocPath } from "@/docs/slugs";
import { listPages } from "@/lib/alternates";
import { BRANDS_URL } from "@zoonk/utils/url";
import { type MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const docs = DOC_SLUGS.map((slug) => ({ url: new URL(getDocPath(slug), BRANDS_URL).toString() }));

  return [...listPages(), ...docs];
}
