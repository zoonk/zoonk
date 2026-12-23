import { CatalogIndexPage } from "@/components/catalog-site/catalog-index";
import { getCatalogTitle } from "@/lib/categories/category";
import { getLocalizedUrl } from "@/lib/metadata/localized-url";
import { getPageShareCardImage } from "@/lib/metadata/share-card-image";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { lang } from "next/root-params";

export const ensureStatic = "navigation";

export async function generateMetadata(): Promise<Metadata> {
  const language = await lang();
  const [t, title] = await Promise.all([getExtracted(), getCatalogTitle(language)]);

  return {
    alternates: { canonical: getLocalizedUrl({ href: "/courses", language }) },
    description: t(
      "Online courses to learn with AI: science, math, languages, exam prep and more. Pick one and get your own study plan, in short interactive lessons. Start free.",
    ),
    openGraph: getPageShareCardImage({ alt: title, href: "/courses", locale: language }),
    robots: { follow: true, index: true },
    title: t({
      description: "A search result's title for the list of every course.",
      message: "Online courses with your own study plan",
    }),
  };
}

export default function Courses() {
  return <CatalogIndexPage />;
}
