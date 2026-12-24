import { LeftOut } from "@/components/courses/left-out";
import { getPoints, getWritingCost } from "@/lib/my-trainings";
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
  const isLaw = points.length > 0 && points.every((point) => point.isLaw);

  const lawTitle = t({
    description: "Over the questions about one law on training.",
    message: "What the law asks",
  });

  const documentsTitle =
    open > 0
      ? t({
          description: "Title of what a company's documents say that its course doesn't.",
          message:
            "{count, plural, one {# thing in your documents isn’t in the course} other {# things in your documents aren’t in the course}}",
          values: { count: open },
        })
      : t("Everything your documents say is settled");

  return (
    <PlaceChildPage
      back={{ href: getDraftPath({ company, trainingId }), label: title }}
      title={isLaw ? lawTitle : documentsTitle}
    >
      <LeftOut company={company} cost={cost} points={points} trainingId={trainingId} />
    </PlaceChildPage>
  );
}

async function PointsOnTheirWay({ params }: Pick<Props, "params">) {
  const [t, { company, training: trainingId }] = await Promise.all([getExtracted(), params]);

  return (
    <PlaceChildPage
      back={{ href: getDraftPath({ company, trainingId }), label: t("Course") }}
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
