import { listUnitCalls } from "@zoonk/core/language/conversations/list-unit-calls";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { CoverSkeleton } from "@zoonk/learn/_components/cover-skeleton";
import { Page, PageTitle } from "@zoonk/learn/_components/page";
import { LearnPageBar } from "@zoonk/learn/shell/learn-bar";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { lang } from "next/root-params";
import { Suspense } from "react";
import { LearnNoGoal } from "../frame/learn-no-goal";
import { LearnNotFound } from "../frame/learn-not-found";
import { redirect } from "../i18n/navigation";
import { MENU_URLS } from "../lib/menu-urls";
import { SpeakingClient } from "./speaking-client";

export async function getSpeakingMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Speaking") };
}

async function SpeakingBar() {
  const t = await getExtracted();

  return <LearnPageBar back={{ href: MENU_URLS.practice }} root title={t("Speaking")} />;
}

async function Title() {
  const t = await getExtracted();
  return <PageTitle>{t("Speaking")}</PageTitle>;
}

async function SpeakingContent() {
  const [language, result] = await Promise.all([lang(), listUnitCalls()]);

  if (result.status === "noGoal" || result.status === "unauthorized") {
    const t = await getExtracted();

    return (
      <>
        <SpeakingBar />
        <LearnNoGoal
          description={t("Calls in the language you’re learning, at your level.")}
          next={MENU_URLS.speaking}
          title={t("Speaking")}
        />
      </>
    );
  }

  if (result.status === "notLanguage") {
    redirect({ href: MENU_URLS.exam, locale: language });
  }

  if (result.status !== "ready") {
    return <LearnNotFound />;
  }

  return <SpeakingClient calls={result.calls} />;
}

function SpeakingSkeleton() {
  return (
    <div className="flex min-w-0 flex-col">
      <SpeakingBar />
      <Page aria-busy="true">
        <Title />
        <CoverShelf>
          <CoverSkeleton />
        </CoverShelf>
      </Page>
    </div>
  );
}

export function SpeakingPage() {
  return (
    <Suspense fallback={<SpeakingSkeleton />}>
      <SpeakingContent />
    </Suspense>
  );
}
