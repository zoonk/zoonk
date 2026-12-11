import { NotFoundPage } from "@/components/errors/not-found-page";
import { redirect } from "@/i18n/navigation";
import { getSpeakingPaper } from "@zoonk/core/language/exam-speaking/get-speaking-paper";
import { LearnPageBar } from "@zoonk/learn/shell/learn-bar";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { PageStyles } from "@zoonk/ui/page-styles/page-styles-root";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { lang } from "next/root-params";
import { Suspense } from "react";
import { LearnNoGoal } from "../_components/learn-no-goal";
import { LearnNotFound } from "../_components/learn-not-found";
import { SpeakingClient } from "./speaking-client";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Speaking practice") };
}

/** `listed` only where the sidebar lists the page: the placeholder, which can't know, and never without a goal. */
async function SpeakingBar({ listed = false }: { listed?: boolean }) {
  const t = await getExtracted();

  return (
    <LearnPageBar
      back={{ href: "/today" }}
      listed={listed ? "learner" : undefined}
      root
      title={t("Speaking practice")}
    />
  );
}

async function SpeakingContent() {
  const [language, result] = await Promise.all([lang(), getSpeakingPaper({})]);

  if (result.status === "noGoal" || result.status === "unauthorized") {
    const t = await getExtracted();

    return (
      <>
        <SpeakingBar />
        <LearnNoGoal
          description={t("Calls in the language you're learning, at your level.")}
          next="/speaking"
          title={t("Speaking practice")}
        />
      </>
    );
  }

  if (result.status === "notLanguage") {
    redirect({ href: "/exam", locale: language });
  }

  if (result.status !== "ready" || !result.paper) {
    return (
      <NotFoundPage>
        <LearnNotFound />
      </NotFoundPage>
    );
  }

  return <SpeakingClient goalId={result.goalId} paper={result.paper} />;
}

function SpeakingSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-8">
      <SpeakingBar listed />
      <div className="flex flex-col gap-2">
        <Skeleton className="h-8 w-48 rounded-lg" />
      </div>
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

export default function SpeakingPage() {
  return (
    <>
      <PageStyles file="[lang]/(app)/(learn)/speaking/page.tsx" />
      <Suspense fallback={<SpeakingSkeleton />}>
        <SpeakingContent />
      </Suspense>
    </>
  );
}
