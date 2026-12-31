import { LanguagePages } from "@/components/language/language-pages";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata() {
  const t = await getExtracted();
  return { title: t("Minutes a week") };
}
export default function WeekPage({
  params,
  searchParams,
}: {
  params: Promise<{ classSubjectId: string; personId: string }>;
  searchParams: Promise<{ week?: string }>;
}) {
  return (
    <Suspense fallback={<Skeleton className="h-64 rounded-xl" />}>
      <LanguagePages params={params} searchParams={searchParams} />
    </Suspense>
  );
}
