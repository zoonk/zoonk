import { ListPage } from "@/components/app/list-page";
import { SignInGate } from "@/components/app/sign-in-gate";
import { readSource } from "@/components/results/results-path";
import { getResultsTitle } from "@/components/results/results-title";
import { TownView } from "@/components/results/town-view";
import { TestRows } from "@/components/today/town-tests";
import { SchoolClasses } from "@/components/town/school-classes";
import { SchoolLeaders } from "@/components/town/school-leaders";
import { TrainingHours } from "@/components/training/training-hours";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getTownSchoolPath } from "@/lib/school-paths";
import { getTownResults } from "@zoonk/core/schools/results/get-results";
import { getTownSchoolTests } from "@zoonk/core/schools/rounds/town-tests";
import { getTownSchool } from "@zoonk/core/schools/town/get-town";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/schools/[schoolId]">;
type Of = { insideId: string; townId: string };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "A page about one school of a town.", message: "School" }) };
}

/** The town's tests this school is taking now, counted in its own classes. */
async function Tests({ insideId, townId }: Of) {
  const [t, tests] = await Promise.all([getExtracted(), getTownSchoolTests({ insideId, townId })]);

  return (
    tests.length > 0 && (
      <PageSection>
        <PageSectionTitle>{t("Tests")}</PageSectionTitle>
        <TestRows tests={tests} />
      </PageSection>
    )
  );
}

/** What its students know, as the town's own picture, and nothing of another school's. */
async function Results({ insideId, searchParams, townId }: Of & Pick<Props, "searchParams">) {
  const [title, search] = await Promise.all([getResultsTitle(), searchParams]);
  const source = readSource(search);
  const answer = await getTownResults({ insideId, schoolId: townId, source });

  // One that answered nothing has no picture. Whoever picked a test keeps the tabs to pick another.
  return (
    answer.status === "ready" &&
    (answer.data.cells.length > 0 || source !== null) && (
      <PageSection>
        <PageSectionTitle>{title}</PageSectionTitle>
        <TownView insideId={insideId} results={answer.data} schoolId={townId} />
      </PageSection>
    )
  );
}

async function School({ params, searchParams }: Props) {
  const { schoolId: insideId } = await params;
  const answer = isUuid(insideId) ? await getTownSchool(insideId) : notFound();

  if (answer.status === "signedOut") {
    return <SignInGate next={getTownSchoolPath(insideId)} />;
  }

  const [t, { school, townId }] = await Promise.all([getExtracted(), readyOrMissing(answer)]);
  const of = { insideId, townId };

  return (
    <PlaceChildPage back={{ href: "/today", label: t("Today") }} title={school.name}>
      <div className="flex flex-col gap-12">
        <div className="flex flex-col gap-8">
          {school.leaders && <SchoolLeaders leaders={school.leaders} />}
          <SchoolClasses school={school} />
        </div>
        <Suspense fallback={null}>
          <Tests {...of} />
        </Suspense>
        <Suspense fallback={null}>
          <Results {...of} searchParams={searchParams} />
        </Suspense>
        <Suspense fallback={null}>
          <TrainingHours schoolId={insideId} />
        </Suspense>
      </div>
    </PlaceChildPage>
  );
}

export default async function TownSchoolPage(props: Props) {
  const t = await getExtracted();

  return (
    <ListPage back={{ href: "/today", label: t("Today") }}>
      <School {...props} />
    </ListPage>
  );
}
