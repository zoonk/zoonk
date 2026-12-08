import { SectionPageHeader } from "@/components/learn/section-page";
import { listCurrentUserGoals } from "@zoonk/core/goals/list-current-user-goals";
import { getStudyReminder } from "@zoonk/core/reminders/get-study-reminder";
import { Page } from "@zoonk/learn/_components/page";
import { PageAsideNote } from "@zoonk/learn/_components/side-detail";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { ProtectedSection } from "../../_components/protected-section";
import { RemindersSettings } from "./reminders-settings";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    description: t("Choose when Zoonk reminds you to study, by email or push notification."),
    robots: { follow: false, index: false },
    title: t("Reminders"),
  };
}

async function RemindersContent() {
  const [reminder, goals] = await Promise.all([getStudyReminder(), listCurrentUserGoals()]);
  const active = goals?.goals.find((goal) => goal.id === goals.activeGoalId);

  return (
    <ProtectedSection allowGuests next="/settings/reminders">
      {reminder && <RemindersSettings reminder={reminder} studyDays={active?.studyDays ?? null} />}
    </ProtectedSection>
  );
}

/** The phone note holds its place beside the rows, so they don't narrow as the reminder arrives. */
function RemindersSkeleton() {
  return (
    <div className="flex flex-col gap-3">
      <Skeleton className="h-30 rounded-lg" />
      <PageAsideNote className="flex flex-col gap-3">
        <Skeleton className="hidden h-5 w-36 xl:in-data-signed-in:block" />
        <Skeleton className="h-4 w-60" />
      </PageAsideNote>
    </div>
  );
}

export default async function RemindersPage() {
  const t = await getExtracted();

  return (
    <Page measure="column">
      <SectionPageHeader title={t("Reminders")} />

      <Suspense fallback={<RemindersSkeleton />}>
        <RemindersContent />
      </Suspense>
    </Page>
  );
}
