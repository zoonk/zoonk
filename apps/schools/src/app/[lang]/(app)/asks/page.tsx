import { SignInGate } from "@/components/app/sign-in-gate";
import { Asks } from "@/components/safety/asks";
import { getCurrentSchool } from "@/lib/current-school";
import { getSignedInPerson } from "@/lib/signed-in-person";
import { getMyAreas } from "@zoonk/core/schools/schools/my-schools";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Who needs you") };
}

type Props = PageProps<"/[lang]/asks">;

/** The message that brought them names its school, which may not be the one they had open last. */
async function OwnAsks({ searchParams }: Pick<Props, "searchParams">) {
  const [person, { school }] = await Promise.all([getSignedInPerson(), searchParams]);

  if (!person) {
    return <SignInGate next="/asks" />;
  }

  const current = isUuid(school) ? null : await getCurrentSchool();
  const schoolId = isUuid(school) ? school : current?.school.id;
  const areas = schoolId ? await getMyAreas({ schoolId }) : {};
  return schoolId && areas.asks ? <Asks key={schoolId} schoolId={schoolId} /> : notFound();
}

export default async function AsksPage({ searchParams }: Props) {
  const t = await getExtracted();

  return (
    <PlaceChildPage
      back={{ href: "/today", label: t("Today") }}
      measure="column"
      title={t({ description: "Students who asked for this adult.", message: "Who needs you" })}
    >
      <Suspense fallback={<Skeleton className="h-40 rounded-2xl" />}>
        <OwnAsks searchParams={searchParams} />
      </Suspense>
    </PlaceChildPage>
  );
}
