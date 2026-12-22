import { getNewsletter } from "@zoonk/core/newsletter/get-newsletter";
import { getStudyReminder } from "@zoonk/core/reminders/get-study-reminder";
import { Page } from "@zoonk/learn/_components/page";
import { SectionPageHeader } from "@zoonk/learner-web/components/learn/section-page";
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
  const [reminder, newsletter] = await Promise.all([getStudyReminder(), getNewsletter()]);

  return (
    <ProtectedSection allowGuests next="/settings/reminders">
      {reminder && (
        <RemindersSettings
          reminder={reminder}
          subscribed={newsletter.status === "ready" ? newsletter.newsletter.subscribed : null}
        />
      )}
    </ProtectedSection>
  );
}

export default async function RemindersPage() {
  const t = await getExtracted();

  return (
    <Page measure="column">
      <SectionPageHeader title={t("Reminders")} />

      <Suspense fallback={<Skeleton className="h-30 rounded-lg" />}>
        <RemindersContent />
      </Suspense>
    </Page>
  );
}
