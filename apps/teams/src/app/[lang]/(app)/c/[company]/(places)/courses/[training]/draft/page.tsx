import { CourseDraft } from "@/components/courses/course-draft";
import { CourseLanguages } from "@/components/courses/course-languages";
import { CourseMenu } from "@/components/courses/course-menu";
import { DraftBar } from "@/components/courses/draft-bar";
import { getCompanyPath } from "@/lib/company-paths";
import { getSituations } from "@/lib/my-practice";
import { getDocuments, getTraining, getWritingCost } from "@/lib/my-trainings";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/courses/[training]/draft">;

async function readTraining({ params }: Pick<Props, "params">) {
  const { company, training: trainingId } = await params;
  return { company, seen: await getTraining({ company, trainingId }) };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [t, { seen }] = await Promise.all([getExtracted(), readTraining({ params })]);
  return { title: seen.status === "ready" ? seen.data.title : t("Course") };
}

async function Draft({ params }: Pick<Props, "params">) {
  const [t, { company, seen }] = await Promise.all([getExtracted(), readTraining({ params })]);
  const training = readyOrMissing(seen);

  const [cost, situations, documents] = await Promise.all([
    getWritingCost(company).then(readyOrMissing),
    getSituations(company).then(readyOrMissing),
    getDocuments(company).then(readyOrMissing),
  ]);

  return (
    <PlaceChildPage
      actions={<CourseMenu company={company} training={training} />}
      back={{ href: getCompanyPath(company, "/courses"), label: t("Courses") }}
      bar={<DraftBar company={company} cost={cost} training={training} />}
      className="gap-10"
      title={training.title}
    >
      <CourseDraft
        company={company}
        cost={cost}
        signable={documents
          .filter(({ isReading, problem }) => !isReading && problem === null)
          .map(({ id, title }) => ({ id, title }))}
        situations={situations}
        training={training}
      />
      <CourseLanguages company={company} cost={cost} training={training} />
    </PlaceChildPage>
  );
}

async function DraftOnItsWay({ params }: Pick<Props, "params">) {
  const [t, { company }] = await Promise.all([getExtracted(), params]);

  return (
    <PlaceChildPage
      back={{ href: getCompanyPath(company, "/courses"), label: t("Courses") }}
      title={<PendingTitle />}
    >
      <RowsSkeleton />
    </PlaceChildPage>
  );
}

export default function DraftPage({ params }: Props) {
  return (
    <Suspense
      fallback={
        <Suspense fallback={null}>
          <DraftOnItsWay params={params} />
        </Suspense>
      }
    >
      <Draft params={params} />
    </Suspense>
  );
}
