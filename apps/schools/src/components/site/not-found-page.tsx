import { Link } from "@zoonk/learner-web/i18n/navigation";
import { Field, Headline } from "@zoonk/ui/components/poster-field";
import { getExtracted } from "next-intl/server";
import { SiteHeader } from "./site-header";

export async function NotFoundPage() {
  const t = await getExtracted();

  return (
    <div className="st flex min-h-dvh flex-col overflow-x-clip" data-slot="public-page">
      <SiteHeader tone="blue" />
      <Field className="flex-1" first tone="blue">
        <main className="st-wrap st-room">
          <Headline as="h1" size="hero">
            {t("Page not found")}
          </Headline>
          <Link className="st-button mt-10" href="/">
            {t({ description: "Leads back to the site's first page.", message: "Home" })}
          </Link>
        </main>
      </Field>
    </div>
  );
}
