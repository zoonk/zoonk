import { Link } from "@zoonk/learner-web/i18n/navigation";
import { SiteNotFound } from "@zoonk/ui/components/site-not-found";
import { getExtracted } from "next-intl/server";
import { SiteHeader } from "./site-header";

export async function NotFoundPage() {
  const t = await getExtracted();

  // copied-on-purpose: each site has a header and words of its own.
  return (
    <SiteNotFound
      header={<SiteHeader tone="blue" />}
      home={t({ description: "Leads back to the site's first page.", message: "Home" })}
      link={Link}
      title={t("Page not found")}
    />
  );
}
