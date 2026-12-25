import { FreshVisit } from "@/components/app/fresh-visit";
import { PracticeSkeleton } from "@/components/practice/practice-skeleton";
import { SituationScreen } from "@/components/practice/situation-screen";
import { getSituationToPractice } from "@/lib/my-practice";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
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

async function Situation(props: Props) {
  const { company, situation, situationId, workId } = await getSituationToPractice(props);

  return (
    <FreshVisit>
      <SituationScreen
        company={company}
        situation={situation}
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
