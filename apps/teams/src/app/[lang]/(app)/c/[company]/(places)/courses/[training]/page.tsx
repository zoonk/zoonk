import { canChange } from "@/components/courses/can-change";
import { WrittenFrom } from "@/components/courses/course-draft";
import { ChangeIt } from "@/components/courses/draft-bar";
import { Give } from "@/components/give/give";
import { Keeper } from "@/components/results/keeper";
import { HardSubjects, Helped, Progress } from "@/components/results/progress";
import { getCompanyPath } from "@/lib/company-paths";
import { getProgress } from "@/lib/lead-reads";
import { getTraining, getWritingCost } from "@/lib/my-trainings";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/courses/[training]">;

async function readProgress({ params }: Pick<Props, "params">) {
  const { company, training: trainingId } = await params;
  return { company, seen: await getProgress({ company, trainingId }) };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [t, { seen }] = await Promise.all([getExtracted(), readProgress({ params })]);
  return { title: seen.status === "ready" ? seen.data.title : t("Course") };
}

/** For whoever writes the company's courses. Anybody else who leads sees how it goes, and nothing of how it's made. */
async function readMaking({ params }: Pick<Props, "params">) {
  const { company, training: trainingId } = await params;

  const [training, cost] = await Promise.all([
    getTraining({ company, trainingId }),
    getWritingCost(company),
  ]);

  return training.status === "ready" && cost.status === "ready"
    ? { cost: cost.data, training: training.data }
    : null;
}

async function Training({ params }: Pick<Props, "params">) {
  const [t, { company, seen }, making] = await Promise.all([
    getExtracted(),
    readProgress({ params }),
    readMaking({ params }),
  ]);

  if (seen.status !== "ready") {
    notFound();
  }

  const { hard, title, today, trainingId } = seen.data;
  const [hardest] = hard;

  return (
    <PlaceChildPage
      actions={
        <Give
          company={company}
          from={{ what: { thing: { kind: "training", trainingId }, title } }}
          size="bar"
          today={today}
        />
      }
      back={{ href: getCompanyPath(company, "/courses"), label: t("Courses") }}
      className="gap-10"
      title={title}
    >
      <Progress company={company} {...seen.data} />
      <HardSubjects
        action={
          making &&
          canChange(making.training) && (
            <ChangeIt
              about={hardest}
              company={company}
              cost={making.cost}
              trainingId={trainingId}
            />
          )
        }
        hard={hard}
      />
      <Helped helped={seen.data.helped} />
      {(seen.data.keeper !== null || seen.data.languages.length > 0) && (
        <Keeper company={company} {...seen.data} />
      )}
      {making && <WrittenFrom {...making.training} />}
    </PlaceChildPage>
  );
}

async function TrainingOnItsWay({ params }: Pick<Props, "params">) {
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

export default function TrainingPage({ params }: Props) {
  return (
    <Suspense
      fallback={
        <Suspense fallback={null}>
          <TrainingOnItsWay params={params} />
        </Suspense>
      }
    >
      <Training params={params} />
    </Suspense>
  );
}
