import { LeftOut } from "@/components/courses/left-out";
import { listToAdd } from "@/components/courses/list-to-add";
import { OpenPointsWords } from "@/components/courses/open-points-words";
import { getLessonsToAdd, getPoints, getWritingCost } from "@/lib/my-trainings";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getCoursePath } from "@/lib/training-paths";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/courses/[training]/left-out">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("What’s in the course") };
}

async function Points({ params }: Pick<Props, "params">) {
  const [t, { company, training: trainingId }] = await Promise.all([getExtracted(), params]);

  const [{ isUnchecked, points, title }, cost] = await Promise.all([
    getPoints({ company, trainingId }).then(readyOrMissing),
    getWritingCost(company).then(readyOrMissing),
  ]);

  // What was just added is being written, and the course's page shows it.
  if (isUnchecked) {
    redirect({ href: getCoursePath({ company, trainingId }), locale: await getAppLocale() });
  }

  const open = points.filter(({ state }) => state === "open");
  const pointIds = listToAdd(points).map(({ id }) => id);

  const toWrite =
    pointIds.length > 0 ? await getLessonsToAdd({ company, pointIds, trainingId }) : null;

  const isLaw = points.length > 0 && (open.length > 0 ? open : points).every((one) => one.isLaw);

  const settled = isLaw
    ? t({
        description: "Over the questions about one law on training.",
        message: "What the law asks",
      })
    : t("Nothing left to decide");

  return (
    <PlaceChildPage
      back={{ href: getCoursePath({ company, trainingId }), label: title }}
      title={open.length > 0 ? <OpenPointsWords count={open.length} isLaw={isLaw} /> : settled}
    >
      <LeftOut
        company={company}
        cost={cost}
        points={points}
        toWrite={toWrite}
        trainingId={trainingId}
      />
    </PlaceChildPage>
  );
}

export default async function LeftOutPage({ params }: Props) {
  const t = await getExtracted();

  return (
    <Suspense
      fallback={
        <PlaceChildPageSkeleton
          back={t({
            description: "[lesson-course] A company's course of lessons.",
            id: "lessonCourse",
            message: "Course",
          })}
        />
      }
    >
      <Points params={params} />
    </Suspense>
  );
}
