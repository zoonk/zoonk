import { FreshVisit } from "@/components/app/fresh-visit";
import { CodeScreen } from "@/components/practice/code-screen";
import { PracticeSkeleton } from "@/components/practice/practice-skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/practice/together">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Practice with a colleague") };
}

async function Code({ params }: Pick<Props, "params">) {
  const { company } = await params;

  return (
    <FreshVisit>
      <CodeScreen company={company} />
    </FreshVisit>
  );
}

export default function TogetherPage({ params }: Props) {
  return (
    <Suspense fallback={<PracticeSkeleton />}>
      <Code params={params} />
    </Suspense>
  );
}
