import { PracticeSkeleton } from "@/components/practice/practice-skeleton";
import { VisitorPractice } from "@/components/try/visitor-practice";
import { findGivingCompany } from "@/lib/giving-company";
import { getRequestPlace } from "@/lib/request-place";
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
      description: "[noun] The page of calls and chats somebody practices before the real ones.",
      message: "Practice",
    }),
  };
}

async function Run({ params }: Pick<Props, "params">) {
  const [{ run: runId }, company, { country }, visit] = await Promise.all([
    params,
    findGivingCompany(),
    getRequestPlace(),
    getVisit(),
  ]);

  const practice = await seeVisitorPractice({ country, runId });

  if (!practice) {
    notFound();
  }

  return (
    <VisitorPractice
      company={company}
      key={runId}
      need={visit?.need ?? ""}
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
