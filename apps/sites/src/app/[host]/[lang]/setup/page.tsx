import { DashboardProvider } from "@/components/dashboard/dashboard-context";
import { DescribePage } from "@/components/describe-page";
import { AcademyWriting } from "@/components/setup/academy-writing";
import { MaterialStep } from "@/components/setup/material-step";
import { SetupGate } from "@/components/setup/setup-gate";
import { SetupScreen } from "@/components/setup/setup-screen";
import { WebsiteArriving } from "@/components/setup/website-arriving";
import { readyOrMissing } from "@/lib/dashboard-answer";
import { getPageProgress } from "@/lib/page-progress";
import { getAcademyMaterial } from "@zoonk/core/brands/pages/get-academy-material";
import { type BrandDashboard, getBrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { type LiveSite, getRequestTeamSite } from "@zoonk/core/brands/sites/get-site";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { MAIN_URL } from "@zoonk/utils/url";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

/** Where a team is with its academy, worked out from what's there, so it's the same on any device. */
async function Step({ company, site }: Pick<BrandDashboard, "company"> & { site: LiveSite }) {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);
  const website = site.website ?? site.name;

  switch (site.state) {
    case "found":
      return (
        <MaterialStep
          company={company}
          material={await getAcademyMaterial().then(readyOrMissing)}
        />
      );
    case "draft":
      return <AcademyWriting site={site} />;
    // A claimed page needs no more proof.
    case "needsProof":
    case "reading":
      return (
        <WebsiteArriving
          progress={await getPageProgress({ language: locale, site })}
          website={website}
        />
      );
    case "unreadable":
      return (
        <SetupScreen
          step="sources"
          title={t({
            description:
              "Title over the box where a company says what it does, because we couldn't read its website.",
            message: "What does {company} do?",
            values: { company: website },
          })}
        >
          <DescribePage />
        </SetupScreen>
      );
    case "refused":
      return (
        <SetupScreen
          step="sources"
          title={t({
            description:
              "Title when we don't build academies for this kind of website. {website} is like “acme.com”.",
            message: "We can’t build an academy for {website}",
            values: { website },
          })}
        />
      );
    case "ready":
      return redirect({ href: "/dashboard", locale });
    default:
      return site.state satisfies never;
  }
}

async function Setup() {
  const [site, dashboard] = await Promise.all([getRequestTeamSite(), getBrandDashboard()]);

  if (!site?.claimed || site.custom) {
    notFound();
  }

  if (dashboard.status !== "ready") {
    return (
      <SetupGate
        loggedOut={dashboard.status === "unauthorized"}
        website={site.website ?? site.hostname}
      />
    );
  }

  const { company, person, subscribed } = dashboard;
  const companiesUrl = new URL("/companies", MAIN_URL).toString();

  return (
    <DashboardProvider dashboard={{ companiesUrl, company, person, subscribed }}>
      <Step company={company} site={site} />
    </DashboardProvider>
  );
}

export default function SetupPage() {
  return (
    <Suspense fallback={null}>
      <Setup />
    </Suspense>
  );
}
