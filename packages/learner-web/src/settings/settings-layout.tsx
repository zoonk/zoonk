import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { SectionPage } from "../components/learn/section-page";
import { LearnerClock } from "../components/learner/learner-clock";
import { LearnerSummarySeed } from "../components/learner/learner-summary-seed";
import { getMenu } from "../lib/menu";
import { SettingsAccountAction } from "./settings-account-action";
import { SettingsAside } from "./settings-aside";
import { SettingsAsideSkeleton, SettingsAsideSlot } from "./settings-aside-slot";
import { SettingsNavbar, SettingsNavbarSkeleton } from "./settings-navbar";

/** `accountAside` goes under the account, and `helpAside` beside Help, where the app has them. */
export async function SettingsLayout({
  accountAside,
  children,
  helpAside,
}: {
  accountAside?: React.ReactNode;
  children: React.ReactNode;
  helpAside?: React.ReactNode;
}) {
  const t = await getExtracted();

  return (
    <>
      <SectionPage
        aside={
          <SettingsAsideSlot
            accountOn={[getMenu("settings").url, getMenu("profile").url, getMenu("support").url]}
            extras={helpAside ? [{ content: helpAside, href: getMenu("support").url }] : []}
          >
            <Suspense fallback={<SettingsAsideSkeleton on={getMenu("profile").url} />}>
              <SettingsAside>{accountAside}</SettingsAside>
            </Suspense>
          </SettingsAsideSlot>
        }
        asideLabel={t("Your account")}
        end={
          <Suspense fallback={null}>
            <SettingsAccountAction />
          </Suspense>
        }
        hub={{ href: getMenu("settings").url, title: t("Settings") }}
        nav={
          <Suspense fallback={<SettingsNavbarSkeleton />}>
            <SettingsNavbar />
          </Suspense>
        }
        parents={[{ href: getMenu("aboutYou").url, title: t("About you") }]}
      >
        <LearnerClock>{children}</LearnerClock>
      </SectionPage>
      <LearnerSummarySeed />
    </>
  );
}
