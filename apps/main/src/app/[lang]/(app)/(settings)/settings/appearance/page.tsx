import { SectionPageHeader } from "@/components/learn/section-page";
import { getLearnerBuddy } from "@/lib/learn/learner-buddy";
import { getLearningProfile } from "@zoonk/core/profile/get-learning-profile";
import {
  Page,
  PageSection,
  PageSectionHeader,
  PageSectionTitle,
} from "@zoonk/learn/_components/page";
import {
  LIST_DETAIL_GRID_CLASS,
  SIDE_DETAIL_PANE_CLASS,
} from "@zoonk/learn/_components/side-detail";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { PageStyles } from "@zoonk/ui/page-styles/page-styles-root";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { lang } from "next/root-params";
import { Suspense } from "react";
import { AppearanceSettings } from "./appearance-settings";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    description: t({
      description:
        "[app-settings] The Preferences page for configuring the buddy, sounds, and app language.",
      message: "Preferences",
    }),
    robots: { follow: false, index: false },
    title: t({
      description:
        "[app-settings] A page inside Settings for the buddy, sounds and app language: use a word other than “Settings”.",
      message: "Preferences",
    }),
  };
}

/** Visitors get only the language, which their browser keeps. */
async function AppearanceContent() {
  const language = await lang();
  const [profile, buddy] = await Promise.all([getLearningProfile(language), getLearnerBuddy()]);

  return (
    <AppearanceSettings
      view={{
        availableGlasses: profile?.availableGlasses ?? [buddy.glasses],
        buddy,
        canPersonalize: profile !== null,
        homeCountry:
          profile?.homeCountry && profile.homeCountryName
            ? { code: profile.homeCountry, name: profile.homeCountryName }
            : null,
        homeCountrySuggested: profile?.suggested ?? [],
        look: {
          beltColor: buddy.beltColor,
          energy: buddy.energy,
          studiedToday: buddy.studiedToday,
        },
        soundsEnabled: profile?.soundsEnabled ?? true,
      }}
    />
  );
}

/** Laid out as the page is, the buddy's card or pane and the rows, so nothing moves as it loads. */
async function AppearanceSkeleton() {
  const t = await getExtracted();

  return (
    <div className={cn("flex flex-col gap-7", LIST_DETAIL_GRID_CLASS)}>
      <Skeleton className="h-22 rounded-xl xl:in-data-signed-in:hidden" />

      <div
        className={cn(
          "hidden xl:in-data-signed-in:col-start-2 xl:in-data-signed-in:row-start-1",
          SIDE_DETAIL_PANE_CLASS,
        )}
      >
        <PageSection>
          <PageSectionHeader>
            <PageSectionTitle>{t("Your buddy")}</PageSectionTitle>
          </PageSectionHeader>
          <Skeleton className="h-41 rounded-xl" />
        </PageSection>
      </div>

      <Skeleton className="h-40 rounded-lg xl:in-data-signed-in:col-start-1 xl:in-data-signed-in:row-start-1" />
    </div>
  );
}

/** Preferences keeps `/settings/appearance`, its earlier address. */
export default async function AppearancePage() {
  const t = await getExtracted();

  return (
    <>
      <PageStyles file="[lang]/(app)/(settings)/settings/appearance/page.tsx" />
      <Page className="flex-1">
        <SectionPageHeader
          title={t({
            description:
              "[app-settings] A page inside Settings for the buddy, sounds and app language: use a word other than “Settings”.",
            message: "Preferences",
          })}
        />

        <Suspense fallback={<AppearanceSkeleton />}>
          <AppearanceContent />
        </Suspense>
      </Page>
    </>
  );
}
