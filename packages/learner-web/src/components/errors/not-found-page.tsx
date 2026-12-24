import { NotFoundStatus } from "@zoonk/ui/components/not-found-status";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

export async function getNotFoundMetadata(): Promise<Metadata> {
  const t = await getExtracted();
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
