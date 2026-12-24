import { FreshVisit } from "@/components/app/fresh-visit";
import { PracticeSkeleton } from "@/components/practice/practice-skeleton";
import { SituationScreen } from "@/components/practice/situation-screen";
import { getSituation } from "@/lib/my-practice";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/practice/[situation]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "[noun] The page of calls and chats somebody practices before the real ones.",
      message: "Practice",
    }),
  };
}

async function Situation({ params, searchParams }: Props) {
  const [{ company, situation: situationId }, { work }] = await Promise.all([params, searchParams]);
  const workId = typeof work === "string" && isUuid(work) ? work : null;
  const found = await getSituation({ company, situationId, workId });

  if (found.status !== "ready") {
    notFound();
  }

  return (
    <FreshVisit>
      <SituationScreen
        company={company}
        situation={found.data}
        situationId={situationId}
        workId={workId}
      />
    </FreshVisit>
  );
}

export default function SituationPage(props: Props) {
  return (
    <Suspense fallback={<PracticeSkeleton />}>
      <Situation {...props} />
    </Suspense>
  );
}
