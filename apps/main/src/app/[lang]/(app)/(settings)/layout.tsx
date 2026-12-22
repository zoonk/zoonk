import { SectionPage } from "@zoonk/learner-web/components/learn/section-page";
import { LearnerClock } from "@zoonk/learner-web/components/learner/learner-clock";
import { LearnerSummarySeed } from "@zoonk/learner-web/components/learner/learner-summary-seed";
import { getMenu } from "@zoonk/learner-web/lib/menu";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { FollowUs } from "./_components/follow-us";
import { SettingsAccountAction } from "./_components/settings-account-action";
import { SettingsAside } from "./_components/settings-aside";
import { SettingsAsideSkeleton, SettingsAsideSlot } from "./_components/settings-aside-slot";
import { SettingsNavbar, SettingsNavbarSkeleton } from "./_components/settings-navbar";

export default async function Layout({ children }: LayoutProps<"/[lang]">) {
  const t = await getExtracted();

  return (
    <>
      <SectionPage
        aside={
          <SettingsAsideSlot
            accountOn={[getMenu("settings").url, getMenu("profile").url, getMenu("support").url]}
            extras={[{ content: <FollowUs />, href: getMenu("support").url }]}
          >
            <Suspense fallback={<SettingsAsideSkeleton on={getMenu("profile").url} />}>
              <SettingsAside />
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
