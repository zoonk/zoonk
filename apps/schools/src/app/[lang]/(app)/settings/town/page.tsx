import { SignInGate } from "@/components/app/sign-in-gate";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { OwnTown } from "@/components/town/own-town";
import { getNamedSchool } from "@/lib/current-school";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getSignedInPerson } from "@/lib/signed-in-person";
import { getOwnTownPath } from "@/lib/town-paths";
import { getSeenTown } from "@zoonk/core/schools/town/get-town";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/settings/town">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "The town or the group a school is in.", message: "Town" }) };
}

async function Town({ searchParams }: Pick<Props, "searchParams">) {
  const [person, search] = await Promise.all([getSignedInPerson(), searchParams]);
  const school = await getNamedSchool(search.school);

  if (!person) {
    return <SignInGate next={getOwnTownPath(school?.id)} />;
  }

  if (!school) {
    return notFound();
  }

  const seen = readyOrMissing(await getSeenTown(school.id));

  return seen.town || seen.asks.length > 0 ? (
    <OwnTown schoolId={school.id} seen={seen} />
  ) : (
    notFound()
  );
}

export default async function OwnTownPage({ searchParams }: Props) {
  const t = await getExtracted();

  return (
    <PlaceChildPage
      back={{ href: "/settings", label: t("Settings") }}
      measure="column"
      title={t({ description: "The town or the group a school is in.", message: "Town" })}
    >
      <Suspense fallback={<ListSkeleton />}>
        <Town searchParams={searchParams} />
      </Suspense>
    </PlaceChildPage>
  );
}
