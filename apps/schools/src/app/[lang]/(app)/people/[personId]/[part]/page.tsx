import { SignInGate } from "@/components/app/sign-in-gate";
import { WaitingPage } from "@/components/app/waiting-page";
import { PersonHealth } from "@/components/people/person-health";
import { listParts } from "@/components/person/list-parts";
import { PartAction, PartBody } from "@/components/person/part-body";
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

  const [t, read] = await Promise.all([getExtracted(), readPerson(personId)]);

  if (!read) {
    return <SignInGate next={getPersonPartPath({ part, personId })} />;
  }

  // A part nobody may open answers as a page that isn't there.
  if (!listParts(read).has(part)) {
    return notFound();
  }

  const back = { href: getStudentPath(personId), label: read.person.name };

  if (part === "health") {
    return (
      <PersonHealth back={back} canChange={read.areas.health === "change"} personId={personId} />
    );
  }

  const asked = { ask: typeof ask === "string" ? ask : undefined, part, read };

  return (
    <PlaceChildPage
      action={
        <Suspense fallback={null}>
          <PartAction {...asked} />
        </Suspense>
      }
      // What each adult may do is one press further, inside the family.
      back={
        part === "can"
          ? { href: getPersonPartPath({ part: "family", personId }), label: t("Family") }
          : back
      }
      className="gap-8"
      measure="column"
      title={<PartTitle part={part} />}
    >
      <Suspense fallback={<Skeleton className="h-40 rounded-xl" />}>
        <PartBody {...asked} />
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
