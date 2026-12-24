import { Poster } from "@/components/poster/poster";
import { PrintButton } from "@/components/poster/print-button";
import { SetupBack } from "@/components/setup/setup-back";
import { getAcademyName } from "@/lib/academy-name";
import { getMainLanguage, getTeamSite } from "@/lib/site";
import { getAcademy } from "@zoonk/core/brands/academy/get-academy";
import { DASHBOARD_PATHS } from "@zoonk/core/brands/sites/dashboard-paths";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { PageTopRow } from "@zoonk/ui/components/page-top";
import { type Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import "./print.css";

export const metadata: Metadata = { robots: { follow: false, index: false } };

/** A code that opens for nobody would only be printed once, so it waits until everyone can scan it. */
async function CounterPoster() {
  const site = await getTeamSite();

  if (site?.state !== "ready") {
    return redirect({ href: DASHBOARD_PATHS.home, locale: await getAppLocale() });
  }

  const language = getMainLanguage(site);

  const [title, { courses }] = await Promise.all([
    getAcademyName({ company: site.name, locale: language }),
    getAcademy({ language, organizationId: site.organizationId }),
  ]);

  const [course] = courses;
  return course ? <Poster course={course} site={site} title={title} /> : notFound();
}

export default function PosterPage() {
  return (
    <div className="bg-muted min-h-dvh px-5 pb-10 print:min-h-0 print:p-0">
      <header className="flex h-16 items-center print:hidden">
        <PageTopRow
          actions={<PrintButton />}
          back={<SetupBack to={DASHBOARD_PATHS.home} />}
          className="w-full"
        />
      </header>
      <main className="mx-auto max-w-xl print:max-w-none">
        <Suspense fallback={null}>
          <CounterPoster />
        </Suspense>
      </main>
    </div>
  );
}
