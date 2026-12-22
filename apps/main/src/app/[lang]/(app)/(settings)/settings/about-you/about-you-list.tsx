import { getProfileQuestions } from "@zoonk/core/profile/questions/get-profile-questions";
import { Page } from "@zoonk/learn/_components/page";
import { firstOpenAboutYouQuestion } from "@zoonk/learn/profile-questions/about-you-order";
import { SectionPageHeader } from "@zoonk/learner-web/components/learn/section-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { ProtectedSection } from "../../_components/protected-section";
import { AboutYouCurrentScreen } from "./about-you-split";

async function AboutYouContent() {
  const view = await getProfileQuestions({ locale: await getAppLocale() });

  return (
    <ProtectedSection allowGuests next="/settings/about-you">
      {view && (
        <AboutYouCurrentScreen fallback={firstOpenAboutYouQuestion(view)?.id ?? null} view={view} />
      )}
    </ProtectedSection>
  );
}

function AboutYouSkeleton() {
  return (
    <div className="flex flex-col gap-7">
      {["h-33", "h-55", "h-22"].map((height) => (
        <div className="flex flex-col gap-3" key={height}>
          <Skeleton className="h-3.5 w-20" />
          <Skeleton className={`${height} rounded-lg`} />
        </div>
      ))}
    </div>
  );
}

export async function AboutYouList() {
  const t = await getExtracted();

  return (
    <Page>
      <SectionPageHeader
        description={t("Your answers shape your examples and your buddy.")}
        title={t("About you")}
      />

      <Suspense fallback={<AboutYouSkeleton />}>
        <AboutYouContent />
      </Suspense>
    </Page>
  );
}
