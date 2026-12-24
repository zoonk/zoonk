import { ColleagueAnswers, ColleaguePlays } from "@/components/practice/colleague-screens";
import { PracticeScreen } from "@/components/practice/practice-screen";
import { PracticeSkeleton } from "@/components/practice/practice-skeleton";
import { getColleaguePart, getPractice } from "@/lib/my-practice";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/practice/run/[run]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "The page of calls and chats somebody practices before the real ones.",
      message: "Practice",
    }),
  };
}

async function ColleagueRun({
  company,
  runId,
  side,
}: {
  company: string;
  runId: string;
  side: string;
}) {
  if (side === "play") {
    const part = await getColleaguePart({ company, runId });

    return part.status === "ready" && !part.data.isEnded ? (
      <ColleaguePlays company={company} part={part.data} runId={runId} />
    ) : (
      notFound()
    );
  }

  const found = await getPractice({ company, runId });

  return found.status === "ready" && !found.data.end ? (
    <ColleagueAnswers company={company} practice={found.data} runId={runId} />
  ) : (
    notFound()
  );
}

async function Run({ params, searchParams }: Props) {
  const [{ company, run: runId }, { side }] = await Promise.all([params, searchParams]);
  const found = await getPractice({ company, runId });

  if (found.status !== "ready") {
    notFound();
  }

  if (found.data.channel === "colleague") {
    return (
      <ColleagueRun company={company} runId={runId} side={side === "play" ? "play" : "answer"} />
    );
  }

  return <PracticeScreen company={company} key={runId} practice={found.data} runId={runId} />;
}

export default function PracticeRunPage(props: Props) {
  return (
    <Suspense fallback={<PracticeSkeleton />}>
      <Run {...props} />
    </Suspense>
  );
}
