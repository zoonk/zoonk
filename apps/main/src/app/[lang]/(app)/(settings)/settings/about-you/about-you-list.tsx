import { SectionPageHeader } from "@/components/learn/section-page";
import { getAppLocale } from "@/i18n/locale";
import { getCurrentUserMemory } from "@zoonk/core/memory/get-current-user-memory";
import { getProfileQuestions } from "@zoonk/core/profile/questions/get-profile-questions";
import { getHowYouLearn } from "@zoonk/core/profile/sayings/get-how-you-learn";
import { Page } from "@zoonk/learn/_components/page";
import { firstOpenAboutYouQuestion } from "@zoonk/learn/profile-questions/about-you-order";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { getExtracted } from "next-intl/server";
import { Fragment, Suspense } from "react";
import { ProtectedSection } from "../../_components/protected-section";
import { AboutYouCurrentScreen } from "./about-you-split";

async function AboutYouContent() {
  const [view, memory, mine] = await Promise.all([
    getAppLocale().then((locale) => getProfileQuestions({ locale })),
    getCurrentUserMemory(),
    getHowYouLearn(),
  ]);

  return (
    <ProtectedSection allowGuests next="/settings/about-you">
      {view && memory && mine && (
        <AboutYouCurrentScreen
          fallback={firstOpenAboutYouQuestion(view)?.id ?? null}
          memory={memory}
          sayings={mine.sayings}
          view={view}
        />
      )}
    </ProtectedSection>
  );
}

function AboutYouSkeleton() {
  return (
    <div className="flex flex-col gap-7">
      {(["learn", "day", "fun"] as const).map((group) => (
        <Fragment key={group}>
          {group === "day" && <Skeleton className="h-16 rounded-lg" />}
          <div className="flex flex-col gap-3">
            <Skeleton className="h-3.5 w-20" />
            <Skeleton className={cn("h-33 rounded-lg", group === "fun" && "h-55")} />
          </div>
        </Fragment>
      ))}
    </div>
  );
}

export async function AboutYouList() {
  const t = await getExtracted();

  return (
    <Page>
      <SectionPageHeader title={t("About you")} />

      <Suspense fallback={<AboutYouSkeleton />}>
        <AboutYouContent />
      </Suspense>
    </Page>
  );
}
