import { FreshVisit } from "@/components/app/fresh-visit";
import { PracticeSkeleton } from "@/components/practice/practice-skeleton";
import { ShowScreen } from "@/components/practice/show-screen";
import { getPractice, getWhoToShow } from "@/lib/my-practice";
import { missing } from "@/lib/ready-or-missing";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/practice/run/[run]/show">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Who can read this?") };
}

async function Show({ params }: Props) {
  const { company, run: runId } = await params;

  const [practice, who] = await Promise.all([
    getPractice({ company, runId }),
    getWhoToShow({ company, runId }),
  ]);

  if (practice.status !== "ready" || !practice.data.end || who.status !== "ready") {
    return missing();
  }

  return (
    <FreshVisit>
      <ShowScreen
        company={company}
        people={who.data.people}
        practice={practice.data}
        runId={runId}
      />
    </FreshVisit>
  );
}

export default function ShowPage(props: Props) {
  return (
    <Suspense fallback={<PracticeSkeleton />}>
      <Show {...props} />
    </Suspense>
  );
}
