import { UserAvatar } from "@/app/[lang]/(app)/(catalog)/_components/user-avatar";
import { getAppLocale } from "@/i18n/locale";
import { getLearnerBuddy } from "@/lib/learn/learner-buddy";
import { getMenu } from "@/lib/menu";
import { getCurrentUserMemory } from "@zoonk/core/memory/get-current-user-memory";
import { getProfileQuestions } from "@zoonk/core/profile/questions/get-profile-questions";
import { getStudyReminder } from "@zoonk/core/reminders/get-study-reminder";
import { getSession } from "@zoonk/core/users/get-session";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { Page, PageHeader, PageHeaderContent, PageTitle } from "@zoonk/learn/_components/page";
import { countAboutYouAnswers } from "@zoonk/learn/profile-questions/about-you-order";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { PageStyles } from "@zoonk/ui/page-styles/page-styles-root";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { SettingsAccountRow } from "../_components/settings-account-button";
import { SettingsHubLists, type SettingsHubValues } from "../_components/settings-links";
import { getSettingsPagesShown } from "../_components/settings-pages-shown";
import ProfilePage from "../profile/page";
import AppearancePage from "./appearance/page";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Settings") };
}

async function AccountRow() {
  const session = await getSession();

  if (!session) {
    return null;
  }

  if (session.user.isAnonymous) {
    return <SettingsAccountRow />;
  }

  return (
    <ListGroup>
      <ListRowLink href={getMenu("profile").url}>
        <span className="flex size-14 shrink-0 self-center overflow-hidden rounded-full text-xl">
          <UserAvatar image={session.user.image} name={session.user.name || session.user.email} />
        </span>
        <ListRowContent>
          <ListRowTitle className="truncate text-lg font-semibold">
            {session.user.name}
          </ListRowTitle>
          <ListRowDescription className="truncate">{session.user.email}</ListRowDescription>
        </ListRowContent>
      </ListRowLink>
    </ListGroup>
  );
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

async function FirstSettingsPage() {
  const session = await getSession();
  return session && !session.user.isAnonymous ? <ProfilePage /> : <AppearancePage />;
}

/**
 * The server can't tell the screen's width, so the hub and the first page both render and CSS shows
 * one. Nothing stands in for the first page while it loads: whose it is decides which page it is.
 */
export default async function SettingsPage() {
  const t = await getExtracted();

  return (
    <>
      <PageStyles file="[lang]/(app)/(settings)/settings/page.tsx" />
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
          <FirstSettingsPage />
        </Suspense>
      </div>
    </>
  );
}
