import { NotFoundPage } from "@/components/errors/not-found-page";
import { redirect } from "@/i18n/navigation";
import { listCalls } from "@zoonk/core/language/conversations/list-calls";
import { listUnitCalls } from "@zoonk/core/language/conversations/list-unit-calls";
import { getSpeakingPaper } from "@zoonk/core/language/exam-speaking/get-speaking-paper";
import { Page, PageTitle } from "@zoonk/learn/_components/page";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { lang } from "next/root-params";
import { Suspense } from "react";
import { LearnNoGoal } from "../_components/learn-no-goal";
import { LearnNotFound } from "../_components/learn-not-found";
import { SpeakingClient } from "./speaking-client";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Speaking") };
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
        <Title />
        <LearnNoGoal
          description={t("Calls in the language you're learning, at your level.")}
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
    return (
      <NotFoundPage>
        <LearnNotFound />
      </NotFoundPage>
    );
  }

  return <SpeakingClient calls={result.calls} history={past.history} paper={paper.paper} />;
}

function SpeakingSkeleton() {
  return (
    <Page aria-busy="true">
      <Title />
      <Skeleton className="h-12 w-full" />
      <Skeleton className="h-40 w-full" />
    </Page>
  );
}

export default function SpeakingPage() {
  return (
    <Suspense fallback={<SpeakingSkeleton />}>
      <SpeakingContent />
    </Suspense>
  );
}
