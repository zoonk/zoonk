import { ColleagueChoice } from "@/components/practice/colleague-choice";
import { PracticeSkeleton } from "@/components/practice/practice-skeleton";
import { getSituationToPractice } from "@/lib/my-practice";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/practice/[situation]/colleague">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("With a colleague") };
}

async function Choice(props: Props) {
  const { company, situation, situationId, workId } = await getSituationToPractice(props);

  return (
    <ColleagueChoice
      company={company}
      person={situation.withColleague}
      situationId={situationId}
      title={situation.title}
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
