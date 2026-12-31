import { getSpeakingPaper } from "@zoonk/core/language/exam-speaking/get-speaking-paper";
import { LearnPageBar } from "@zoonk/learn/shell/learn-bar";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { lang } from "next/root-params";
import { Suspense } from "react";
import { DetailSkeleton } from "../components/learn/detail-skeleton";
import { redirect } from "../i18n/navigation";
import { MENU_URLS } from "../lib/menu-urls";
import { SpeakingExamClient } from "./speaking-exam-client";

export async function getSpeakingExamMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Speaking exam") };
}

async function SpeakingExamContent() {
  const [language, result] = await Promise.all([lang(), getSpeakingPaper()]);

  if (result.status !== "ready" || !result.paper) {
    return redirect({ href: MENU_URLS.speaking, locale: language });
  }

  return <SpeakingExamClient goalId={result.goalId} paper={result.paper} />;
}

async function SpeakingExamSkeleton() {
  const t = await getExtracted();

  return (
    <DetailSkeleton
      aside={false}
      bar={
        <LearnPageBar
          back={{ href: MENU_URLS.speaking, label: t("Speaking") }}
          title={t("Speaking exam")}
        />
      }
      title={t("Speaking exam")}
    />
  );
}

export function SpeakingExamPage() {
  return (
    <Suspense fallback={<SpeakingExamSkeleton />}>
      <SpeakingExamContent />
    </Suspense>
  );
}
