import { ColleagueChoice } from "@/components/practice/colleague-choice";
import { PracticeSkeleton } from "@/components/practice/practice-skeleton";
import { getSituation } from "@/lib/my-practice";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/practice/[situation]/colleague">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("With a colleague") };
}

async function Choice({ params, searchParams }: Props) {
  const [{ company, situation: situationId }, { work }] = await Promise.all([params, searchParams]);
  const workId = typeof work === "string" && isUuid(work) ? work : null;
  const found = await getSituation({ company, situationId, workId });

  if (found.status !== "ready") {
    notFound();
  }

  return (
    <ColleagueChoice
      company={company}
      person={found.data.withColleague}
      situationId={situationId}
      title={found.data.title}
      workId={workId}
    />
  );
}

export default function ColleaguePage(props: Props) {
  return (
    <Suspense fallback={<PracticeSkeleton />}>
      <Choice {...props} />
    </Suspense>
  );
}
