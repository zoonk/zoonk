import { CourseDraft } from "@/components/courses/course-draft";
import { CourseLanguages } from "@/components/courses/course-languages";
import { CourseMenu } from "@/components/courses/course-menu";
import { DraftBar } from "@/components/courses/draft-bar";
import { OurCourse } from "@/components/required/our-course";
import { Said } from "@/components/results/progress";
import { getCompanyPath } from "@/lib/company-paths";
import { getTrainingPath } from "@/lib/lead-paths";
import { getMyCompany } from "@/lib/my-company";
import { getSituations } from "@/lib/my-practice";
import { getDocuments, getPoints, getTraining, getWritingCost } from "@/lib/my-trainings";
import { hasSettings, leadsPeople } from "@/lib/places";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getRequirementPath } from "@/lib/required-paths";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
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

  return {
    title:
      seen.status === "ready"
        ? seen.data.title
        : t({
            description: "[lesson-course] A company's course of lessons.",
            id: "lessonCourse",
            message: "Course",
          }),
  };
}

/** A law's course of ours has nothing to edit: whoever runs the company has a page for it, and others read it here. */
async function openOurs({ params }: Pick<Props, "params">, trainingId: string): Promise<void> {
  const [mine, locale] = await Promise.all([getMyCompany(params), getAppLocale()]);

  if (mine && hasSettings(mine)) {
    redirect({ href: getRequirementPath(mine.address, trainingId), locale });
  }
}

async function Draft({ params }: Pick<Props, "params">) {
  const [t, { company, seen }, mine] = await Promise.all([
    getExtracted(),
    readTraining({ params }),
    getMyCompany(params),
  ]);

  const training = readyOrMissing(seen);

  if (training.law) {
    await openOurs({ params }, training.id);

    return (
      <PlaceChildPage
        back={{ href: getCompanyPath(company, "/courses"), label: t("Courses") }}
        title={training.title}
      >
        <OurCourse company={company} law={training.law} />
      </PlaceChildPage>
    );
  }

  const [cost, situations, documents, points] = await Promise.all([
    getWritingCost(company).then(readyOrMissing),
    getSituations(company).then(readyOrMissing),
    getDocuments(company).then(readyOrMissing),
    training.left.openPoints > 0
      ? getPoints({ company, trainingId: training.id }).then(readyOrMissing)
      : null,
  ]);

  const openPointIds = (points?.points ?? [])
    .filter(({ state }) => state === "open")
    .map(({ id }) => id);

  // Its own page is how it goes, which this one is opened from.
  const hasPage = training.state === "ready" && mine !== null && leadsPeople(mine);

  return (
    <PlaceChildPage
      actions={<CourseMenu company={company} training={training} />}
      back={
        hasPage
          ? { href: getTrainingPath(company, training.id), label: training.title }
          : { href: getCompanyPath(company, "/courses"), label: t("Courses") }
      }
      bar={
        <DraftBar company={company} cost={cost} openPointIds={openPointIds} training={training} />
      }
      title={
        hasPage && training.editions.length > 0
          ? t({ description: "Title of a page with the lessons of a course.", message: "Lessons" })
          : training.title
      }
    >
      <CourseDraft
        company={company}
        cost={cost}
        signable={documents
          .filter(({ isWhole }) => isWhole)
          .map(({ id, title }) => ({ id, title }))}
        situations={situations}
        training={training}
      />
      {!hasPage && <Said said={training.said} />}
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
