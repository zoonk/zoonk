import { ListPage } from "@/components/app/list-page";
import { SignInGate } from "@/components/app/sign-in-gate";
import { isUse, readMonth, readSource } from "@/components/results/results-path";
import { getResultsTitle } from "@/components/results/results-title";
import { TownView } from "@/components/results/town-view";
import { UsageView } from "@/components/results/usage-view";
import { LetGoButton } from "@/components/town/let-go-button";
import { SchoolClasses, SchoolHead, SchoolTests } from "@/components/town/school-page-parts";
import { UnopenedSchool } from "@/components/town/unopened-school";
import { TrainingHours } from "@/components/training/training-hours";
import { canAddSchools } from "@/lib/can-open";
import { getCurrentSchool } from "@/lib/current-school";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { SCHOOLS_PATH, getTownSchoolPath } from "@/lib/town-paths";
import { getTownResults, getTownUse } from "@zoonk/core/schools/results/get-results";
import { getTownSchoolTests } from "@zoonk/core/schools/rounds/town-tests";
import { getMyAreas } from "@zoonk/core/schools/schools/my-schools";
import { getTownSchool, getTownStart } from "@zoonk/core/schools/town/get-town";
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
        <SchoolTests tests={tests} />
      </PageSection>
    )
  );
}

/** What its students know or how much they do, as the town's own picture, and nothing of another school's. */
async function Results({ insideId, searchParams, townId }: Of & Pick<Props, "searchParams">) {
  const [title, search] = await Promise.all([getResultsTitle(), searchParams]);
  const source = readSource(search);

  if (isUse(search)) {
    const use = await getTownUse({ insideId, month: readMonth(search), schoolId: townId });

    return (
      use.status === "ready" && (
        <PageSection>
          <PageSectionTitle>{title}</PageSectionTitle>
          <UsageView
            insideId={insideId}
            isTown
            learningPath={getTownSchoolPath(insideId)}
            schoolId={townId}
            use={use.data}
          />
        </PageSection>
      )
    );
  }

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

/** One nobody signed in to yet, which the town's own list of them says. */
async function findUnopened(insideId: string) {
  const current = await getCurrentSchool();

  if (!current || !canAddSchools(current.areas)) {
    return null;
  }

  const townId = current.school.id;
  const start = await getTownStart(townId);
  const waiting = start.status === "ready" ? start.data.waiting : [];
  const school = waiting.find(({ id }) => id === insideId);
  return school ? { school, townId } : null;
}

async function School({ params, searchParams }: Props) {
  const { schoolId: insideId } = await params;

  const [answer, unopened] = isUuid(insideId)
    ? await Promise.all([getTownSchool(insideId), findUnopened(insideId)])
    : notFound();

  const t = await getExtracted();

  if (unopened) {
    return (
      <PlaceChildPage
        back={{ href: SCHOOLS_PATH, label: t("Schools") }}
        title={unopened.school.name}
      >
        <div className="flex flex-col gap-10">
          <UnopenedSchool school={unopened.school} />
          <LetGoButton isEmpty {...unopened} />
        </div>
      </PlaceChildPage>
    );
  }

  if (answer.status === "signedOut") {
    return <SignInGate next={getTownSchoolPath(insideId)} />;
  }

  const { school, townId } = readyOrMissing(answer);
  const areas = await getMyAreas({ schoolId: townId });
  const of = { insideId, townId };

  return (
    <PlaceChildPage
      back={{ href: SCHOOLS_PATH, label: t("Schools") }}
      header={<SchoolHead crest={school} leaders={school.leaders} name={school.name} />}
    >
      <div className="flex flex-col gap-10">
        <SchoolClasses school={school} />
        <Suspense fallback={null}>
          <Tests {...of} />
        </Suspense>
        <Suspense fallback={null}>
          <Results {...of} searchParams={searchParams} />
        </Suspense>
        <Suspense fallback={null}>
          <TrainingHours isPart schoolId={insideId} />
        </Suspense>
        {canAddSchools(areas) && <LetGoButton isEmpty={false} school={school} townId={townId} />}
      </div>
    </PlaceChildPage>
  );
}

export default async function TownSchoolPage(props: Props) {
  const t = await getExtracted();

  return (
    <ListPage back={{ href: SCHOOLS_PATH, label: t("Schools") }}>
      <School {...props} />
    </ListPage>
  );
}
