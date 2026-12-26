import { SchoolOnly } from "@/components/app/school-only";
import { AskScreen } from "@/components/ask/ask-screen";
import { canAsk } from "@/lib/can-open";
import { getSchoolWords } from "@zoonk/core/schools/schools/get-school-words";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

async function getTitle(): Promise<string> {
  const t = await getExtracted();

  return t({
    description: "The page where somebody asks about their school's numbers.",
    message: "Ask",
  });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTitle() };
}

async function Screen({ canExport, schoolId }: { canExport: boolean; schoolId: string }) {
  const words = await getSchoolWords({ language: await getAppLocale(), schoolId });
  return <AskScreen canExport={canExport} key={schoolId} schoolId={schoolId} words={words} />;
}

export default async function AskPage() {
  const [t, title] = await Promise.all([getExtracted(), getTitle()]);

  return (
    <PlaceChildPage back={{ href: "/today", label: t("Today") }} title={title}>
      <Suspense fallback={<Skeleton className="h-12 w-full rounded-lg" />}>
        <SchoolOnly can={canAsk} next="/ask">
          {({ areas, school }) => (
            <Screen canExport={areas.exports === "change"} schoolId={school.id} />
          )}
        </SchoolOnly>
      </Suspense>
    </PlaceChildPage>
  );
}
