import { Link } from "@/i18n/navigation";
import { SiteNotFound } from "@zoonk/ui/components/site-page-frame";
import { useExtracted } from "next-intl";
import { SiteHeader } from "./site-header";

export function NotFoundPage() {
  const t = useExtracted();

  return (
    <SiteNotFound
      header={SiteHeader}
      home={t({ description: "Leads back to the site's first page.", message: "Home" })}
      link={Link}
      title={t("Page not found")}
    />
  );
}
