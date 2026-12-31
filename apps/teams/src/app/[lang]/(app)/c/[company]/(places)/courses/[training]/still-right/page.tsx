import { LessonRows } from "@/components/courses/lesson-rows";
import { StillRightBar } from "@/components/courses/still-right-bar";
import { getCompanyPath } from "@/lib/company-paths";
import { getKeptCourse } from "@/lib/keep-right";
import { getWritingCost } from "@/lib/my-trainings";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getStillRightLessonPath } from "@/lib/training-paths";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/courses/[training]/still-right">;

/** One read for the page and the tab's name: whichever came first would hold back the other. */
async function readKept({ params }: Pick<Props, "params">) {
  const { company, training: trainingId } = await params;
  const kept = await getKeptCourse({ company, trainingId });
  const cost = kept.canChange ? readyOrMissing(await getWritingCost(company)) : null;
  return { company, cost, kept, trainingId };
}

async function getTitle({ params }: Pick<Props, "params">): Promise<string> {
  const [t, { kept }] = await Promise.all([getExtracted(), readKept({ params })]);

  return t({
    description:
      "Title of a page that asks whoever keeps a course right to look at it again. {title} is the course.",
    message: "Is {title} still right?",
    values: { title: kept.title },
  });
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: await getTitle({ params }) };
}

/** Whoever keeps a course right may answer, whatever else they do at the company. */
async function StillRight({ params }: Pick<Props, "params">) {
  const [t, title, { company, cost, kept, trainingId }] = await Promise.all([
    getExtracted(),
    getTitle({ params }),
    readKept({ params }),
  ]);

  return (
    <PlaceChildPage
      back={{
        href: getCompanyPath(company),
        label: t({ description: "[app-home] The first page of a company's app.", message: "Home" }),
      }}
      bar={
        kept.isAsked && (
          <StillRightBar company={company} cost={cost} fixer={kept.fixer} trainingId={trainingId} />
        )
      }
      title={title}
    >
      <LessonRows
        lessons={kept.lessons.map(({ id: lessonId, ...lesson }) => ({
          ...lesson,
          href: getStillRightLessonPath({ company, lessonId, trainingId }),
        }))}
      />
    </PlaceChildPage>
  );
}

export default async function StillRightPage({ params }: Props) {
  const t = await getExtracted();

  return (
    <Suspense
      fallback={
        <PlaceChildPageSkeleton
          back={t({
            description: "[app-home] The first page of a company's app.",
            message: "Home",
          })}
        />
      }
    >
      <StillRight params={params} />
    </Suspense>
  );
}
