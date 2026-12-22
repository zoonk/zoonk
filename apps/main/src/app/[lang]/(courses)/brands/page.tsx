import { BrandsPage } from "@/components/brands/brands-page";
import { getLocalizedUrl } from "@/lib/metadata/localized-url";
import { getPageShareCardImage } from "@/lib/metadata/share-card-image";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { lang } from "next/root-params";

export async function generateMetadata(): Promise<Metadata> {
  const language = await lang();
  const t = await getExtracted();

  const title = t({
    description: "A search result's title for the page that lists brands.",
    message: "Learn to use what you have, from who makes it",
  });

  return {
    alternates: { canonical: getLocalizedUrl({ href: "/brands", language }) },
    description: t(
      "Find the brands you use and follow them. Say what you want to do, and get a short plan of lessons for it.",
    ),
    openGraph: getPageShareCardImage({ alt: title, href: "/brands", locale: language }),
    robots: { follow: true, index: true },
    title,
  };
}

export default function Brands() {
  return <BrandsPage />;
}
