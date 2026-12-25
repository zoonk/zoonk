import { Link } from "@zoonk/learner-web/i18n/navigation";
import { SiteNotFound } from "@zoonk/ui/components/site-page-frame";
import { getExtracted } from "next-intl/server";
import { SiteHeader } from "./site-header";

export async function NotFoundPage() {
  const t = await getExtracted();

  return (
    <SiteNotFound
      header={SiteHeader}
      home={t({ description: "Leads back to the site's first page.", message: "Home" })}
      link={Link}
      title={t("Page not found")}
    />
  );
}
