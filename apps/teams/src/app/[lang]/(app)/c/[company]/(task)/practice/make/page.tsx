import { FreshVisit } from "@/components/app/fresh-visit";
import { MakeScreen } from "@/components/practice/make-screen";
import { PracticeSkeleton } from "@/components/practice/practice-skeleton";
import { getSituations } from "@/lib/my-practice";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/practice/make">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "[noun] The page of calls and chats somebody practices before the real ones.",
      message: "Practice",
    }),
  };
}

async function Make({ params }: Props) {
  const { company } = await params;
  const { status } = await getSituations(company);

  // Only whoever writes for the company gets an answer.
  if (status !== "ready") {
    notFound();
  }

  return (
    <FreshVisit>
      <MakeScreen company={company} />
    </FreshVisit>
  );
}

export default function MakePage(props: Props) {
  return (
    <Suspense fallback={<PracticeSkeleton />}>
      <Make {...props} />
    </Suspense>
  );
}
