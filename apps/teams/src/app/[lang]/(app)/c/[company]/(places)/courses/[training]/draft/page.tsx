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
import { leadsPeople, runsCompany } from "@/lib/places";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getRequirementPath } from "@/lib/required-paths";
import { getCoursePath } from "@/lib/training-paths";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/courses/[training]/draft">;

/** One read for the page and the tab's name: whichever came first would hold back the other. */
async function readDraft({ params }: Pick<Props, "params">) {
  const { company, training: trainingId } = await params;

  const [seen, cost, situations, documents] = await Promise.all([
    getTraining({ company, trainingId }),
    getWritingCost(company),
    getSituations(company),
    getDocuments(company),
  ]);

  const points =
    seen.status === "ready" && !seen.data.law && seen.data.left.openPoints > 0
      ? await getPoints({ company, trainingId })
      : null;

  return { company, cost, documents, points, seen, situations };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [t, { seen }] = await Promise.all([getExtracted(), readDraft({ params })]);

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

  if (mine && runsCompany(mine)) {
    redirect({ href: getRequirementPath(mine.address, trainingId), locale });
  }
}

async function Draft({ params }: Pick<Props, "params">) {
  const [t, { company, points, seen, ...answers }, mine] = await Promise.all([
    getExtracted(),
    readDraft({ params }),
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

  // Its draft is the course's own page.
  if (training.state === "draft" && training.editions.length > 0) {
    redirect({
      href: getCoursePath({ company, trainingId: training.id }),
      locale: await getAppLocale(),
    });
  }

  const cost = readyOrMissing(answers.cost);
  const situations = readyOrMissing(answers.situations);
  const documents = readyOrMissing(answers.documents);

  const openPointIds = (points ? readyOrMissing(points).points : [])
    .filter(({ state }) => state === "open")
    .map(({ id }) => id);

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

export default async function DraftPage({ params }: Props) {
  const t = await getExtracted();

  return (
    <Suspense fallback={<PlaceChildPageSkeleton back={t("Courses")} />}>
      <Draft params={params} />
    </Suspense>
  );
}
