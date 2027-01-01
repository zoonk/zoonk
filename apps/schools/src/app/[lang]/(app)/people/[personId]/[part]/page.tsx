import { SignInGate } from "@/components/app/sign-in-gate";
import { WaitingPage } from "@/components/app/waiting-page";
import { listParts } from "@/components/person/list-parts";
import { PartBody } from "@/components/person/part-body";
import { PartTitle } from "@/components/person/part-title";
import { getPersonPartPath, isPersonPart } from "@/lib/person-paths";
import { readPerson } from "@/lib/read-person";
import { getStudentPath } from "@/lib/school-paths";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/people/[personId]/[part]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "A page about one person at a school.", message: "Person" }) };
}

async function Part({ params, searchParams }: Props) {
  const [{ part, personId }, { ask }] = await Promise.all([params, searchParams]);

  if (!isPersonPart(part)) {
    return notFound();
  }

  const read = await readPerson(personId);

  if (!read) {
    return <SignInGate next={getPersonPartPath({ part, personId })} />;
  }

  // A part nobody may open answers as a page that isn't there.
  if (!listParts(read).has(part)) {
    return notFound();
  }

  return (
    <PlaceChildPage
      back={{ href: getStudentPath(personId), label: read.person.name }}
      className="gap-8"
      measure="column"
      title={<PartTitle part={part} />}
    >
      <Suspense fallback={<Skeleton className="h-40 rounded-xl" />}>
        <PartBody ask={typeof ask === "string" ? ask : undefined} part={part} read={read} />
      </Suspense>
    </PlaceChildPage>
  );
}

export default function PersonPartPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<WaitingPage from="today" />}>
      <Part params={params} searchParams={searchParams} />
    </Suspense>
  );
}
