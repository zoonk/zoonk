import { SchoolOnly } from "@/components/app/school-only";
import { LibraryRowsSkeleton } from "@/components/library/library-home";
import { TrainingView } from "@/components/training/training-view";
import { canUseLibrary } from "@/lib/can-open";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getTraining } from "@zoonk/core/schools/training/get-training";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

async function getTitle() {
  const t = await getExtracted();

  return t({
    description: "Courses teachers take for themselves.",
    message: "Courses for teachers",
  });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTitle() };
}

async function Courses({ schoolId }: { schoolId: string }) {
  const language = await getAppLocale();
  return <TrainingView {...readyOrMissing(await getTraining({ language, schoolId }))} />;
}

export default async function TrainingPage() {
  const t = await getExtracted();

  return (
    <PlaceChildPage
      back={{
        href: "/library",
        label: t({ description: "A school's official topics.", message: "Library" }),
      }}
      title={await getTitle()}
    >
      <Suspense fallback={<LibraryRowsSkeleton />}>
        <SchoolOnly can={canUseLibrary} next="/library/training">
          {({ school }) => <Courses schoolId={school.id} />}
        </SchoolOnly>
      </Suspense>
    </PlaceChildPage>
  );
}
