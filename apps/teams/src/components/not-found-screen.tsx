import { Link } from "@zoonk/learner-web/i18n/navigation";
import { SiteNotFound } from "@zoonk/ui/components/site-not-found";
import { useExtracted } from "next-intl";
import { SiteHeader } from "./site-header";

// copied-on-purpose: words are read from the app that shows them, beside its own header.
export function NotFoundScreen() {
  const t = useExtracted();

  return (
    <SiteNotFound
      header={<SiteHeader tone="blue" />}
      home={t({ description: "Leads back to the site's first page.", message: "Home" })}
      link={Link}
      title={t("Page not found")}
    />
  );
}
