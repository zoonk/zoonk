import { PickScreen } from "@/components/practice/pick-screen";
import { PracticeSkeleton } from "@/components/practice/practice-skeleton";
import { getWhatToShow } from "@/lib/my-practice";
import { missing } from "@/lib/ready-or-missing";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/practice/pick/[work]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Pick one to show") };
}

async function Pick({ params }: Props) {
  const { company, work: workId } = await params;
  const found = await getWhatToShow({ company, workId });

  return found.status === "ready" ? <PickScreen company={company} {...found.data} /> : missing();
}

export default function PickPage(props: Props) {
  return (
    <Suspense fallback={<PracticeSkeleton />}>
      <Pick {...props} />
    </Suspense>
  );
}
