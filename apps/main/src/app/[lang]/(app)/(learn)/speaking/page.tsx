import { listCalls } from "@zoonk/core/language/conversations/list-calls";
import { listUnitCalls } from "@zoonk/core/language/conversations/list-unit-calls";
import { getSpeakingPaper } from "@zoonk/core/language/exam-speaking/get-speaking-paper";
import { Page, PageTitle } from "@zoonk/learn/_components/page";
import { LearnPageBar } from "@zoonk/learn/shell/learn-bar";
import { LearnNoGoal } from "@zoonk/learner-web/frame/learn-no-goal";
import { LearnNotFound } from "@zoonk/learner-web/frame/learn-not-found";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { lang } from "next/root-params";
import { Suspense } from "react";
import { SpeakingClient } from "./speaking-client";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Speaking") };
}

/** `listed` only where the sidebar lists the page: the placeholder, which can't know, and never without a goal. */
async function SpeakingBar({ listed = false }: { listed?: boolean }) {
  const t = await getExtracted();

  return (
    <LearnPageBar
      back={{ href: "/today" }}
      listed={listed ? "learner" : undefined}
      root
      title={t("Speaking")}
    />
  );
}

async function Title() {
  const t = await getExtracted();
  return <PageTitle>{t("Speaking")}</PageTitle>;
}

async function SpeakingContent() {
  const [language, result, paper, past] = await Promise.all([
    lang(),
    listUnitCalls(),
    getSpeakingPaper({}),
    listCalls(),
  ]);

  if (result.status === "noGoal" || result.status === "unauthorized") {
    const t = await getExtracted();

    return (
      <>
        <SpeakingBar />
        <LearnNoGoal
          description={t("Calls in the language you’re learning, at your level.")}
          next="/speaking"
          title={t("Speaking")}
        />
      </>
    );
  }

  if (result.status === "notLanguage") {
    redirect({ href: "/exam", locale: language });
  }

  if (result.status !== "ready" || paper.status !== "ready" || past.status !== "ready") {
    return <LearnNotFound />;
  }

  return <SpeakingClient calls={result.calls} history={past.history} paper={paper.paper} />;
}

function SpeakingSkeleton() {
  return (
    <div className="flex min-w-0 flex-col">
      <SpeakingBar listed />
      <Page aria-busy="true">
        <Title />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-40 w-full" />
      </Page>
    </div>
  );
}

export default function SpeakingPage() {
  return (
    <Suspense fallback={<SpeakingSkeleton />}>
      <SpeakingContent />
    </Suspense>
  );
}
