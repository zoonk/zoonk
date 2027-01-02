import { FreshVisit } from "@/components/app/fresh-visit";
import { PracticeSkeleton } from "@/components/practice/practice-skeleton";
import { FinishWork } from "@/components/required/finish-work";
import { getWhatsLeft } from "@/lib/required-reads";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/finish/[work]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "A button. Opens a course's page, which says what's left of it.",
      message: "What’s left",
    }),
  };
}

async function Finish({ params }: Pick<Props, "params">) {
  const { company, work } = await params;

  return (
    <FreshVisit>
      <FinishWork company={company} left={await getWhatsLeft(company, work)} workId={work} />
    </FreshVisit>
  );
}

export default function FinishPage({ params }: Props) {
  return (
    <Suspense fallback={<PracticeSkeleton />}>
      <Finish params={params} />
    </Suspense>
  );
}
