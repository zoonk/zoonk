import { PracticeSkeleton } from "@/components/practice/practice-skeleton";
import { VisitorPractice } from "@/components/try/visitor-practice";
import { NEW_COMPANY_PATH } from "@/lib/company-paths";
import { getRequestPlace } from "@/lib/request-place";
import { NEED_PARAM } from "@/lib/site-paths";
import { getVisit } from "@/lib/visit";
import { findReadyId, seeVisitorPractice } from "@zoonk/core/teams/try/practice-with-visitor";
import { VISITOR_PLACE } from "@zoonk/core/teams/try/visitor";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/start/practice/[run]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "The page of calls and chats somebody practices before the real ones.",
      message: "Practice",
    }),
  };
}

async function Run({ params }: Pick<Props, "params">) {
  const [{ run: runId }, { country }, visit] = await Promise.all([
    params,
    getRequestPlace(),
    getVisit(),
  ]);

  const practice = await seeVisitorPractice({ country, runId });

  if (!practice) {
    notFound();
  }

  const query = visit ? `?${NEED_PARAM}=${encodeURIComponent(visit.need)}` : "";

  return (
    <VisitorPractice
      giveHref={`${NEW_COMPANY_PATH}${query}`}
      key={runId}
      place={VISITOR_PLACE}
      practice={practice}
      readyId={findReadyId(practice.title) ?? ""}
      runId={runId}
    />
  );
}

export default function VisitorPracticePage({ params }: Props) {
  return (
    <Suspense fallback={<PracticeSkeleton />}>
      <Run params={params} />
    </Suspense>
  );
}
