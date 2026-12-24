import { SignInGate } from "@/components/app/sign-in-gate";
import { AdultParts } from "@/components/people/adult-parts";
import { OfficeParts } from "@/components/people/office-parts";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getSignedInPerson } from "@/lib/signed-in-person";
import { getPerson } from "@zoonk/core/schools/people/get-people";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/people/[personId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "A page about one person at a school.", message: "Person" }) };
}

async function Person({ params }: Pick<Props, "params">) {
  const [t, { personId }, reader] = await Promise.all([
    getExtracted(),
    params,
    getSignedInPerson(),
  ]);

  if (!isUuid(personId)) {
    notFound();
  }

  if (!reader) {
    return <SignInGate next={`/people/${personId}`} />;
  }

  const person = readyOrMissing(await getPerson({ personId }));
  const isStudent = person.enrollments.length > 0;

  return (
    <PlaceChildPage
      back={{ href: "/people", label: t("People") }}
      className="gap-10"
      measure="column"
      title={
        <span className="flex items-center gap-4">
          <PersonAvatar className="size-12 text-base" person={person} size="default" />
          <span className="min-w-0 wrap-break-word">{person.name}</span>
        </span>
      }
    >
      {isStudent ? <OfficeParts person={person} /> : <AdultParts person={person} />}
    </PlaceChildPage>
  );
}

function PersonSkeleton({ back }: { back: { href: string; label: string } }) {
  return (
    <PlaceChildPage back={back} className="gap-10" measure="column" title={<PendingTitle />}>
      <div aria-hidden="true" className="flex flex-col gap-4">
        <Skeleton className="h-4 w-24 rounded-sm" />
        <Skeleton className="h-4 rounded-sm" />
        <Skeleton className="h-4 rounded-sm" />
      </div>
    </PlaceChildPage>
  );
}

export default async function PersonPage({ params }: Props) {
  const t = await getExtracted();

  return (
    <Suspense fallback={<PersonSkeleton back={{ href: "/people", label: t("People") }} />}>
      <Person params={params} />
    </Suspense>
  );
}
