import { LeftOut } from "@/components/courses/left-out";
import { listToAdd } from "@/components/courses/list-to-add";
import { OpenPointsWords } from "@/components/courses/open-points-words";
import { getLessonsToAdd, getPoints, getWritingCost } from "@/lib/my-trainings";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getDraftPath } from "@/lib/training-paths";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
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

  const [{ points, title }, cost] = await Promise.all([
    getPoints({ company, trainingId }).then(readyOrMissing),
    getWritingCost(company).then(readyOrMissing),
  ]);

  const open = points.filter(({ state }) => state === "open").length;
  const pointIds = listToAdd(points).map(({ id }) => id);

  const toWrite =
    pointIds.length > 0 ? await getLessonsToAdd({ company, pointIds, trainingId }) : null;

  const isLaw = points.length > 0 && points.every((point) => point.isLaw);

  const settled = isLaw
    ? t({
        description: "Over the questions about one law on training.",
        message: "What the law asks",
      })
    : t("Nothing left to decide");

  return (
    <PlaceChildPage
      back={{ href: getDraftPath({ company, trainingId }), label: title }}
      title={
        open > 0 ? (
          <OpenPointsWords
            count={open}
            files={new Set(points.flatMap(({ document }) => document ?? [])).size}
          />
        ) : (
          settled
        )
      }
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

async function PointsOnTheirWay({ params }: Pick<Props, "params">) {
  const [t, { company, training: trainingId }] = await Promise.all([getExtracted(), params]);

  return (
    <PlaceChildPage
      back={{
        href: getDraftPath({ company, trainingId }),
        label: t({
          description: "[lesson-course] A company's course of lessons.",
          id: "lessonCourse",
          message: "Course",
        }),
      }}
      title={<PendingTitle />}
    >
      <RowsSkeleton />
    </PlaceChildPage>
  );
}

export default function LeftOutPage({ params }: Props) {
  return (
    <Suspense
      fallback={
        <Suspense fallback={null}>
          <PointsOnTheirWay params={params} />
        </Suspense>
      }
    >
      <Points params={params} />
    </Suspense>
  );
}
