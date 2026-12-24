import { canChange } from "@/components/courses/can-change";
import { WrittenFrom } from "@/components/courses/course-draft";
import { ChangeIt } from "@/components/courses/draft-bar";
import { Give } from "@/components/give/give";
import { RecordRow } from "@/components/required/record-row";
import { Keeper } from "@/components/results/keeper";
import { HardSubjects, Helped, Progress, ProgressNames } from "@/components/results/progress";
import { WriteTo } from "@/components/results/write-to";
import { getCompanyPath } from "@/lib/company-paths";
import { getProgress, getProgressNames } from "@/lib/lead-reads";
import { getTraining, getWritingCost } from "@/lib/my-trainings";
import { getTaughtPath } from "@/lib/training-paths";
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

/** Up to this many, everybody fits under the count, and one message reaches whoever still has it. */
const SMALL_TEAM = 20;

async function SmallTeam({ params }: Pick<Props, "params">) {
  const { company, seen } = await readProgress({ params });

  if (seen.status !== "ready" || seen.data.people === 0 || seen.data.people > SMALL_TEAM) {
    return null;
  }

  const { dueOn, title, today, trainingId } = seen.data;
  const names = await getProgressNames({ company, trainingId });

  if (names.status !== "ready") {
    return null;
  }

  const { people } = names.data;
  const toGo = people.filter(({ state }) => state !== "done");

  const thing = {
    dueOn,
    id: trainingId,
    kind: "training",
    minutes: null,
    people: toGo,
    title,
  } as const;

  return (
    <>
      {toGo.length > 0 && <WriteTo company={company} thing={thing} today={today} />}
      <ProgressNames
        company={company}
        people={[...toGo, ...people.filter(({ state }) => state === "done")]}
        today={today}
      />
    </>
  );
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
      <Suspense fallback={null}>
        <SmallTeam params={params} />
      </Suspense>
      {seen.data.canTeach && <RecordRow href={getTaughtPath({ company, trainingId })} />}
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
