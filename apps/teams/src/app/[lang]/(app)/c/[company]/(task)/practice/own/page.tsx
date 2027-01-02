import { FreshVisit } from "@/components/app/fresh-visit";
import { OwnScreen } from "@/components/practice/own-screen";
import { PracticeSkeleton } from "@/components/practice/practice-skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/practice/own">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "[noun] The page of calls and chats somebody practices before the real ones.",
      message: "Practice",
    }),
  };
}

async function Own({ params }: Props) {
  const { company } = await params;

  return (
    <FreshVisit>
      <OwnScreen company={company} />
    </FreshVisit>
  );
}

export default function OwnPage(props: Props) {
  return (
    <Suspense fallback={<PracticeSkeleton />}>
      <Own {...props} />
    </Suspense>
  );
}
