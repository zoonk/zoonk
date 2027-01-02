import { type ChosenSchool } from "@/components/setup/chosen-school";
import { NewSchool } from "@/components/setup/new-school";
import { StepPage } from "@/components/setup/step-page";
import { ListSkeleton } from "@/components/student-app/list-skeleton";
import { getSignedInPerson } from "@/lib/signed-in-person";
import { findOfficialSchools } from "@zoonk/core/schools/official-schools/find-official-schools";
import { getRequestCountry } from "@zoonk/utils/locale-request";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { headers } from "next/headers";
import { Suspense } from "react";

type Query = Awaited<PageProps<"/[lang]/new">["searchParams"]>;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "The page where someone starts.", message: "Your school" }) };
}

/** What someone had chosen before they signed in. */
function readChosen({ name, place, school, town, university }: Query): ChosenSchool | null {
  if (typeof name !== "string" || !name) {
    return null;
  }

  const where = typeof town === "string" && town ? town : null;

  if (isUuid(school)) {
    return { from: "list", id: school, name, town: where };
  }

  if (typeof place !== "string") {
    return null;
  }

  const about = { isUniversity: university !== undefined, name, place };
  return where ? { from: "typed", town: where, ...about } : { from: "alone", ...about };
}

async function Steps({ searchParams }: Pick<PageProps<"/[lang]/new">, "searchParams">) {
  const [query, person, sent] = await Promise.all([searchParams, getSignedInPerson(), headers()]);
  const chosen = readChosen(query);
  const country = getRequestCountry(sent);
  const name = typeof query.name === "string" ? query.name.trim() : "";

  return (
    <NewSchool
      chosen={chosen}
      country={country}
      found={chosen ? [] : await findOfficialSchools({ country, typed: name })}
      name={name}
      signedIn={person !== null}
    />
  );
}

export default async function NewSchoolPage({ searchParams }: PageProps<"/[lang]/new">) {
  const t = await getExtracted();

  return (
    <Suspense
      fallback={
        <StepPage title={t("What’s your school called?")}>
          <ListSkeleton rows={2} />
        </StepPage>
      }
    >
      <Steps searchParams={searchParams} />
    </Suspense>
  );
}
