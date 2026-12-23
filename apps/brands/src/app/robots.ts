import { BRANDS_URL } from "@zoonk/utils/url";
import { type MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return { rules: { allow: "/", userAgent: "*" }, sitemap: `${BRANDS_URL}/sitemap.xml` };
}
