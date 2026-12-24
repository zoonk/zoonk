import { TaughtPage, getTaughtTitle } from "@/components/required/taught-page";
import { getTrainingPath } from "@/lib/lead-paths";
import { PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/courses/[training]/taught">;

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTaughtTitle() };
}

async function Taught({ params }: Pick<Props, "params">) {
  const { company, training: trainingId } = await params;

  return (
    <TaughtPage
      back={getTrainingPath(company, trainingId)}
      company={company}
      trainingId={trainingId}
    />
  );
}

export default async function Page({ params }: Props) {
  return (
    <Suspense fallback={<PlaceChildPageSkeleton title={await getTaughtTitle()} />}>
      <Taught params={params} />
    </Suspense>
  );
}
