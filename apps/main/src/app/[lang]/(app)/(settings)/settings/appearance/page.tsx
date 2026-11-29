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
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { lang } from "next/root-params";
import { Suspense } from "react";
import { AppearanceSettings } from "./appearance-settings";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    description: t("Preferences"),
    robots: { follow: false, index: false },
    title: t({
      description:
        "A page inside Settings for the buddy, sounds and app language: use a word other than “Settings”.",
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

function SectionSkeleton({ className, label }: { className: string; label: string }) {
  return (
    <PageSection>
      <PageSectionHeader>
        <PageSectionTitle>{label}</PageSectionTitle>
      </PageSectionHeader>
      <Skeleton className={className} />
    </PageSection>
  );
}

/** Laid out as the page is, rows and the buddy's pane where it has one, so nothing moves as it loads. */
async function AppearanceSkeleton() {
  const t = await getExtracted();

  return (
    <div className={cn("flex flex-col gap-7", LIST_DETAIL_GRID_CLASS)}>
      <div className="xl:in-data-signed-in:hidden">
        <SectionSkeleton className="h-15 rounded-lg" label={t("Your buddy")} />
      </div>

      <div
        className={cn(
          "hidden xl:in-data-signed-in:col-start-2 xl:in-data-signed-in:row-start-1",
          SIDE_DETAIL_PANE_CLASS,
        )}
      >
        <SectionSkeleton className="h-41 rounded-xl" label={t("Your buddy")} />
      </div>

      <div className="flex flex-col gap-7 xl:in-data-signed-in:col-start-1 xl:in-data-signed-in:row-start-1">
        <SectionSkeleton className="h-30 rounded-lg" label={t("Lessons")} />
        <SectionSkeleton className="h-30 rounded-lg" label={t("Language and region")} />
      </div>
    </div>
  );
}

/** Preferences keeps `/settings/appearance`, its earlier address. */
export default async function AppearancePage() {
  const t = await getExtracted();

  return (
    <Page className="flex-1">
      <SectionPageHeader
        title={t({
          description:
            "A page inside Settings for the buddy, sounds and app language: use a word other than “Settings”.",
          message: "Preferences",
        })}
      />

      <Suspense fallback={<AppearanceSkeleton />}>
        <AppearanceContent />
      </Suspense>
    </Page>
  );
}
