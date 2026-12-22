import { getRequestSite, getSitePage } from "@zoonk/core/brands/sites/get-site";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { buttonVariants } from "@zoonk/ui/components/button";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { host, lang } from "next/root-params";
import { Suspense } from "react";

async function Home() {
  const [site, segment, locale, t] = await Promise.all([
    getRequestSite(),
    host(),
    lang(),
    getExtracted(),
  ]);

  if (!site || site.hostname !== segment) {
    notFound();
  }

  const language = site.languages.includes(locale) ? locale : (site.languages[0] ?? locale);
  const page = await getSitePage({ language, organizationId: site.organizationId });

  return (
    <main className="mx-auto flex min-h-[75dvh] max-w-lg flex-col justify-center gap-6 px-5 py-12">
      <h1 className="text-title text-balance wrap-anywhere">{page?.question ?? site.name}</h1>
      {page && <p className="text-muted-foreground text-pretty wrap-anywhere">{page.example}</p>}
      {(site.claimed || site.state === "ready") && (
        <Link className={buttonVariants({ size: "lg" })} href="/start">
          {t("Get started")}
        </Link>
      )}
    </main>
  );
}
export default function SitePage() {
  return (
    <Suspense>
      <Home />
    </Suspense>
  );
}
