import { FreshVisit } from "@/components/app/fresh-visit";
import { BringPeople } from "@/components/people/bring-people";
import { StepPage } from "@/components/steps/step-page";
import { getMyPlace } from "@/lib/my-company";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/people/add">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Bring your people") };
}

async function Bring({ params, searchParams }: Props) {
  const [company, query] = await Promise.all([
    getMyPlace({ params, place: "people" }),
    searchParams,
  ]);

  return (
    <FreshVisit>
      <BringPeople company={company} isNew={query.new === "1"} />
    </FreshVisit>
  );
}

export default function BringPeoplePage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<StepPage title="" />}>
      <Bring params={params} searchParams={searchParams} />
    </Suspense>
  );
}
