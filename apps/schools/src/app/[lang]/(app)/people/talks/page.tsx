import { SignInGate } from "@/components/app/sign-in-gate";
import { TalkList } from "@/components/attention/talks";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { getCurrentSchool } from "@/lib/current-school";
import { getSignedInPerson } from "@/lib/signed-in-person";
import { getMyAreas } from "@zoonk/core/schools/schools/my-schools";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/people/talks">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "Students the school's team talks about in its weekly meeting.",
      message: "To talk about this week",
    }),
  };
}

async function Talks({ searchParams }: Pick<Props, "searchParams">) {
  const [person, { school }] = await Promise.all([getSignedInPerson(), searchParams]);

  if (!person) {
    return <SignInGate next="/people/talks" />;
  }

  const current = isUuid(school) ? null : await getCurrentSchool();
  const schoolId = isUuid(school) ? school : current?.school.id;
  const areas = schoolId ? await getMyAreas({ schoolId }) : {};
  return schoolId && areas.care ? <TalkList key={schoolId} schoolId={schoolId} /> : notFound();
}

export default async function TalksPage({ searchParams }: Props) {
  const t = await getExtracted();

  return (
    <Suspense
      fallback={
        <PlaceChildPage back={{ href: "/people", label: t("People") }} title={<PendingTitle />}>
          <ListSkeleton />
        </PlaceChildPage>
      }
    >
      <Talks searchParams={searchParams} />
    </Suspense>
  );
}
