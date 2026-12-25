import { NotFoundStatus } from "@zoonk/ui/components/not-found-status";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

/** In the page's language, or in `locale` for an address that has none. */
export async function getNotFoundMetadata(locale?: SupportedLocale): Promise<Metadata> {
  const t = await getExtracted(locale && { locale });
  return { robots: { follow: false, index: false }, title: t("Page not found") };
}

export function NotFoundPage({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <NotFoundStatus />
    </>
  );
}
