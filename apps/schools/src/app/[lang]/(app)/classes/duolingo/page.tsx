import { SignInGate } from "@/components/app/sign-in-gate";
import { BringLanguages, CheckLanguages } from "@/components/language/bring-languages";
import { languageOptions } from "@/components/language/language-options";
import { getCurrentSchool } from "@/lib/current-school";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getImport } from "@zoonk/core/schools/imports/get-import";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { isUuid } from "@zoonk/utils/uuid";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = { searchParams: Promise<{ list?: string }> };
export async function generateMetadata() {
  const t = await getExtracted();
  return { title: t("Classes from Duolingo") };
}
async function MoveClasses({ searchParams }: Props) {
  const [current, { list }, t] = await Promise.all([
    getCurrentSchool(),
    searchParams,
    getExtracted(),
  ]);

  if (!current) {
    return <SignInGate next="/classes/duolingo" />;
  }

  const schoolId = current.school.id;
  const seen = isUuid(list) ? readyOrMissing(await getImport({ importId: list, schoolId })) : null;

  if (list && !seen?.duolingo) {
    notFound();
  }

  return (
    <PlaceChildPage
      title={t("Classes from Duolingo")}
      measure="column"
      back={{ href: "/classes", label: t("Classes") }}
    >
      {list && seen ? (
        <CheckLanguages
          languages={await languageOptions()}
          schoolId={schoolId}
          importId={list}
          seen={seen}
        />
      ) : (
        <BringLanguages schoolId={schoolId} />
      )}
    </PlaceChildPage>
  );
}
export default function DuolingoPage({ searchParams }: Props) {
  return (
    <Suspense fallback={<Skeleton className="h-36 rounded-xl" />}>
      <MoveClasses searchParams={searchParams} />
    </Suspense>
  );
}
