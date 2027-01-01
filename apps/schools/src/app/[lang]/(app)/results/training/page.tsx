import { SchoolOnly } from "@/components/app/school-only";
import { getResultsTitle } from "@/components/results/results-title";
import { TrainingHours } from "@/components/training/training-hours";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

async function getTitle(): Promise<string> {
  const t = await getExtracted();

  return t({
    description: "Opens the courses a school's teachers took, and for how long.",
    message: "Teacher training",
  });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTitle() };
}

export default async function TrainingPage() {
  return (
    <PlaceChildPage
      back={{ href: "/results", label: await getResultsTitle() }}
      measure="column"
      title={await getTitle()}
    >
      <Suspense fallback={<Skeleton className="h-40 rounded-xl" />}>
        <SchoolOnly can={({ results }) => results !== undefined} next="/results/training">
          {({ school }) => <TrainingHours schoolId={school.id} />}
        </SchoolOnly>
      </Suspense>
    </PlaceChildPage>
  );
}
