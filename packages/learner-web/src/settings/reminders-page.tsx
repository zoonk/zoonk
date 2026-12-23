import { getNewsletter } from "@zoonk/core/newsletter/get-newsletter";
import { getStudyReminder } from "@zoonk/core/reminders/get-study-reminder";
import { Page } from "@zoonk/learn/_components/page";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { SectionPageHeader } from "../components/learn/section-page";
import { ProtectedSection } from "./protected-section";
import { RemindersSettings, type SetNewsletter } from "./reminders-settings";

export async function getRemindersMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    description: t("Choose when Zoonk reminds you to study, by email or push notification."),
    robots: { follow: false, index: false },
    title: t("Reminders"),
  };
}

type Props = { setNewsletter?: SetNewsletter };

async function RemindersContent({ setNewsletter }: Props) {
  const [reminder, newsletter] = await Promise.all([
    getStudyReminder(),
    setNewsletter ? getNewsletter() : null,
  ]);

  return (
    <ProtectedSection allowGuests next="/settings/reminders">
      {reminder && (
        <RemindersSettings
          reminder={reminder}
          setNewsletter={setNewsletter}
          subscribed={newsletter?.status === "ready" ? newsletter.newsletter.subscribed : null}
        />
      )}
    </ProtectedSection>
  );
}

/** `setNewsletter` adds the app's own newsletter to what the learner can turn off. */
export async function RemindersPage({ setNewsletter }: Props) {
  const t = await getExtracted();

  return (
    <Page measure="column">
      <SectionPageHeader title={t("Reminders")} />

      <Suspense fallback={<Skeleton className="h-30 rounded-lg" />}>
        <RemindersContent setNewsletter={setNewsletter} />
      </Suspense>
    </Page>
  );
}
