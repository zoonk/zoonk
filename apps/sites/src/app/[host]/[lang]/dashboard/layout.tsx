import { DashboardProvider } from "@/components/dashboard/dashboard-context";
import { DashboardFrame } from "@/components/dashboard/dashboard-frame";
import { DashboardGate } from "@/components/dashboard/dashboard-gate";
import { PageRoom } from "@/components/dashboard/dashboard-page";
import { KeepSignedIn } from "@/components/dashboard/keep-signed-in";
import { PrivateBar } from "@/components/private-bar";
import { SetupGate } from "@/components/setup/setup-gate";
import { TeamSiteProvider } from "@/lib/site-provider";
import { getBrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import { getRequestTeamSite } from "@zoonk/core/brands/sites/get-site";
import { isPrivateSite } from "@zoonk/core/brands/sites/private-site";
import { LearnerClock } from "@zoonk/learner-web/components/learner/learner-clock";
import { RefreshStalePages } from "@zoonk/learner-web/lib/http/refresh-stale-pages";
import { AfterHydration } from "@zoonk/ui/components/after-hydration";
import { MAIN_URL } from "@zoonk/utils/url";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import "@/app/learner.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { robots: { follow: false, index: false }, title: t("Dashboard") };
}

/** Each page's own read checks the membership again: this only decides what is drawn around it. */
async function TeamDashboard({ children }: { children: React.ReactNode }) {
  const [site, dashboard] = await Promise.all([getRequestTeamSite(), getBrandDashboard()]);

  // Only the company's zoonk.app address has a dashboard, since it holds the whole account's session.
  if (!site?.claimed || site.custom) {
    notFound();
  }

  if (dashboard.status !== "ready") {
    const loggedOut = dashboard.status === "unauthorized";

    return isPrivateSite(site) ? (
      <SetupGate loggedOut={loggedOut} website={site.website ?? site.hostname} />
    ) : (
      <DashboardGate
        company={{ color: site.color, logo: site.logo, name: site.name }}
        loggedOut={loggedOut}
      />
    );
  }

  const { company, person, subscribed } = dashboard;
  const companiesUrl = new URL("/companies", MAIN_URL).toString();

  return (
    <DashboardProvider dashboard={{ companiesUrl, company, person, subscribed }}>
      <LearnerClock>
        <DashboardFrame bar={isPrivateSite(site) && <PrivateBar over="frame" />}>
          {children}
        </DashboardFrame>
      </LearnerClock>
      <KeepSignedIn />
    </DashboardProvider>
  );
}

/** Until it's known who is looking, the frame and a page's room stand in the first HTML. */
export default function DashboardLayout({ children }: LayoutProps<"/[host]/[lang]/dashboard">) {
  return (
    <TeamSiteProvider>
      <Suspense
        fallback={
          <DashboardFrame>
            <PageRoom />
          </DashboardFrame>
        }
      >
        <TeamDashboard>{children}</TeamDashboard>
      </Suspense>
      <AfterHydration>
        <RefreshStalePages everyPage />
      </AfterHydration>
    </TeamSiteProvider>
  );
}
