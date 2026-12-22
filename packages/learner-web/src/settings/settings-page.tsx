import { getCurrentUserMemory } from "@zoonk/core/memory/get-current-user-memory";
import { getProfileQuestions } from "@zoonk/core/profile/questions/get-profile-questions";
import { getStudyReminder } from "@zoonk/core/reminders/get-study-reminder";
import { getLearnerSession } from "@zoonk/core/users/get-session";
import { Page, PageHeader, PageHeaderContent, PageTitle } from "@zoonk/learn/_components/page";
import { countAboutYouAnswers } from "@zoonk/learn/profile-questions/about-you-order";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { getAppLocale } from "../i18n/locale";
import { getLearnerBuddy } from "../lib/learn/learner-buddy";
import { AppearancePage } from "./appearance-page";
import { SettingsAccountRow } from "./settings-account-button";
import { SettingsHubLists, type SettingsHubValues } from "./settings-links";
import { getSettingsPagesShown } from "./settings-pages-shown";
import { SettingsProfileRow } from "./settings-profile-row";

export async function getSettingsMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Settings") };
}

async function AccountRow() {
  const session = await getLearnerSession();

  if (!session) {
    return null;
  }

  if (session.user.isAnonymous) {
    return <SettingsAccountRow />;
  }

  return <SettingsProfileRow email={session.user.email} name={session.user.name} />;
}

async function getHubValues(): Promise<SettingsHubValues> {
  const [reminder, questions, memory, buddy] = await Promise.all([
    getStudyReminder(),
    getAppLocale().then((locale) => getProfileQuestions({ locale })),
    getCurrentUserMemory(),
    getLearnerBuddy(),
  ]);

  return {
    aboutYou: questions && countAboutYouAnswers(questions),
    buddy,
    memory: memory?.facts.length ?? null,
    reminders: reminder && { on: reminder.email.on || reminder.push.on, time: reminder.time },
  };
}

async function SettingsHubContent() {
  const [shown, values] = await Promise.all([getSettingsPagesShown(), getHubValues()]);

  return (
    <>
      <AccountRow />
      <SettingsHubLists {...shown} values={values} />
    </>
  );
}

function SettingsHubSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <Skeleton className="h-14 w-full rounded-lg" />
      <Skeleton className="h-33 w-full rounded-lg" />
      <Skeleton className="h-22 w-full rounded-lg" />
    </div>
  );
}

async function FirstSettingsPage({ profile }: { profile?: React.ReactNode }) {
  const session = await getLearnerSession();
  return profile && session && !session.user.isAnonymous ? profile : <AppearancePage />;
}

/**
 * The server can't tell the screen's width, so the hub and the first page both render and CSS shows
 * one. `profile` is the account's own page, where the app has it. Nothing stands in for the first page while it loads: whose it is decides which page it is.
 */
export async function SettingsPage({ profile }: { profile?: React.ReactNode }) {
  const t = await getExtracted();

  return (
    <>
      <Page className="md:hidden">
        <PageHeader>
          <PageHeaderContent>
            <PageTitle>{t("Settings")}</PageTitle>
          </PageHeaderContent>
        </PageHeader>

        <Suspense fallback={<SettingsHubSkeleton />}>
          <SettingsHubContent />
        </Suspense>
      </Page>

      {/* Not a box of its own, so the first page sits in the section like on its own URL. */}
      <div className="hidden md:contents">
        <Suspense fallback={null}>
          <FirstSettingsPage profile={profile} />
        </Suspense>
      </div>
    </>
  );
}
