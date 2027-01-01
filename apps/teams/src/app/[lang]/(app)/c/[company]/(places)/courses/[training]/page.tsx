import { DraftPage } from "@/components/courses/draft/draft-page";
import { LedPage, MadePage } from "@/components/courses/going/going-page";
import { KeptPage } from "@/components/courses/going/kept-page";
import { OurCourse } from "@/components/required/our-course";
import { getCompanyPath } from "@/lib/company-paths";
import { keepGiving } from "@/lib/give-paths";
import { getProgress } from "@/lib/lead-reads";
import { getMyCompany } from "@/lib/my-company";
import { getTraining } from "@/lib/my-trainings";
import { runsCompany } from "@/lib/places";
import { missing } from "@/lib/ready-or-missing";
import { getRequirementPath } from "@/lib/required-paths";
import { readOurCourse } from "@zoonk/core/teams/required/read-our-course";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/courses/[training]">;

/** One read for the page and the tab's name: whichever came first would hold back the other. */
async function readCourse({ params }: Pick<Props, "params">) {
  const { company, training: trainingId } = await params;

  const [training, progress] = await Promise.all([
    getTraining({ company, trainingId }),
    getProgress({ company, trainingId }),
  ]);

  return {
    making: training.status === "ready" ? training.data : null,
    seen: progress.status === "ready" ? progress.data : null,
  };
}

async function isOnItsWay(seen: Awaited<ReturnType<typeof readCourse>>["seen"]): Promise<boolean> {
  const cardId = seen?.lawGiving?.cardId;

  const ours = cardId ? await readOurCourse({ cardId, locale: await getAppLocale() }) : null;

  return ours !== null && ours.course !== "written";
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [t, { making, seen }] = await Promise.all([getExtracted(), readCourse({ params })]);

  return {
    title:
      making?.title ??
      seen?.title ??
      t({
        description: "[lesson-course] A company's course of lessons.",
        id: "lessonCourse",
        message: "Course",
      }),
  };
}

async function Course({ params, searchParams }: Props) {
  const [t, { making, seen }, { company, training: trainingId }, mine] = await Promise.all([
    getExtracted(),
    readCourse({ params }),
    params,
    getMyCompany(params),
  ]);

  if (!mine) {
    return missing();
  }

  const { address, color, isClosed } = mine;

  // A law's course of ours has nothing to edit: whoever runs the company has a page for it. So has whoever leads a
  // team, until all of it is written: each lesson turns there.
  if (making?.law ? runsCompany(mine) : await isOnItsWay(seen)) {
    const [query, locale] = await Promise.all([searchParams, getAppLocale()]);
    redirect({ href: keepGiving(getRequirementPath(address, trainingId), query), locale });
  }

  if (making?.law && !seen) {
    return (
      <PlaceChildPage
        back={{ href: getCompanyPath(company, "/courses"), label: t("Courses") }}
        header={false}
      >
        <OurCourse company={company} law={making.law} training={making} />
      </PlaceChildPage>
    );
  }

  // Off the list, and nobody has it: there's nothing to do with it here.
  if (making?.state === "retired" && !seen?.people) {
    redirect({ href: getCompanyPath(address, "/courses"), locale: await getAppLocale() });
  }

  if (making?.state === "draft" && making.editions.length > 0) {
    return <DraftPage color={color} company={company} training={making} />;
  }

  if (making && !making.law) {
    return (
      <MadePage color={color} company={company} isClosed={isClosed} making={making} seen={seen} />
    );
  }

  return seen ? (
    <LedPage color={color} company={company} isClosed={isClosed} seen={seen} />
  ) : (
    <KeptPage company={company} trainingId={trainingId} />
  );
}

export default async function CoursePage(props: Props) {
  const t = await getExtracted();

  return (
    <Suspense fallback={<PlaceChildPageSkeleton back={t("Courses")} />}>
      <Course {...props} />
    </Suspense>
  );
}
