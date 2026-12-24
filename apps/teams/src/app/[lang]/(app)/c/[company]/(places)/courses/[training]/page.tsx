import { ExplainBetter } from "@/components/courses/ask-for-change";
import { canChange } from "@/components/courses/can-change";
import { SourceRows } from "@/components/courses/source-rows";
import { Give } from "@/components/give/give";
import { RecordRow } from "@/components/required/record-row";
import { Keeper } from "@/components/results/keeper";
import {
  HardSubjects,
  Helped,
  News,
  Progress,
  ProgressNames,
  Said,
} from "@/components/results/progress";
import { WriteTo } from "@/components/results/write-to";
import { getCompanyPath } from "@/lib/company-paths";
import { getProgress, getProgressNames } from "@/lib/lead-reads";
import { getTraining, getWritingCost } from "@/lib/my-trainings";
import { getDraftPath, getTaughtPath } from "@/lib/training-paths";
import { findWhoseDay } from "@zoonk/core/teams/results/_utils/whose-day";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { LearnLink } from "@zoonk/learn/learn-link";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { buttonVariants } from "@zoonk/ui/components/button";
import { type Metadata } from "next";
import { useExtracted } from "next-intl";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/courses/[training]">;

async function readProgress({ params }: Pick<Props, "params">) {
  const { company, training: trainingId } = await params;
  return { company, seen: await getProgress({ company, trainingId }) };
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

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [t, { seen }, making] = await Promise.all([
    getExtracted(),
    readProgress({ params }),
    readMaking({ params }),
  ]);

  const title = seen.status === "ready" ? seen.data.title : making?.training.title;

  return {
    title:
      title ??
      t({
        description: "[lesson-course] A company's course of lessons.",
        id: "lessonCourse",
        message: "Course",
      }),
  };
}

/** Up to this many, everybody fits under the count. */
const SMALL_TEAM = 20;

type Seen = Extract<Awaited<ReturnType<typeof getProgress>>, { status: "ready" }>["data"];

/** Whoever still has it and whose day is next, when one message can still be about them, and everybody's names in a small team. */
async function WhoStillHasIt({ company, seen }: { company: string; seen: Seen }) {
  const { done, people: count, title, today, trainingId } = seen;

  if (count === 0 || done === count) {
    return null;
  }

  const [started, notYet] = await Promise.all(
    (["started", "notYet"] as const).map((state) =>
      getProgressNames({ company, state, trainingId }),
    ),
  );

  // More than a page of them is a reminder's work, not somebody's note.
  if (
    started?.status !== "ready" ||
    notYet?.status !== "ready" ||
    started.data.next ||
    notYet.data.next
  ) {
    return null;
  }

  const thing = {
    ...findWhoseDay([...started.data.people, ...notYet.data.people], today),
    id: trainingId,
    kind: "training",
    minutes: null,
    title,
  } as const;

  return <WriteTo company={company} thing={thing} today={today} />;
}

const STATE_ORDER = { done: 2, notYet: 1, started: 0 } as const;

type Named = { dueOn: Date | null; state: keyof typeof STATE_ORDER };

/** Whoever still has it first, by the day it's for. */
function byStateThenDay(a: Named, b: Named): number {
  const toDay = ({ dueOn, state }: Named) =>
    dueOn && state !== "done" ? dueOn.getTime() : Number.MAX_SAFE_INTEGER;

  return STATE_ORDER[a.state] - STATE_ORDER[b.state] || toDay(a) - toDay(b);
}

async function SmallTeam({ company, seen }: { company: string; seen: Seen }) {
  const { people: count, today, trainingId } = seen;

  if (count === 0 || count > SMALL_TEAM) {
    return null;
  }

  const names = await getProgressNames({ company, trainingId });

  return names.status === "ready" ? (
    <ProgressNames
      company={company}
      people={names.data.people.toSorted(byStateThenDay)}
      today={today}
    />
  ) : null;
}

/** How it goes for the people somebody leads. */
function Going({ company, making, seen }: { company: string; making: Making; seen: Seen }) {
  const { canTeach, hard, trainingId } = seen;
  const [hardest] = hard;

  return (
    <>
      <Progress company={company} {...seen} />
      <News company={company} news={seen.news} trainingId={trainingId} />
      <Suspense fallback={null}>
        <WhoStillHasIt company={company} seen={seen} />
        <SmallTeam company={company} seen={seen} />
      </Suspense>
      {canTeach && <RecordRow href={getTaughtPath({ company, trainingId })} />}
      <HardSubjects
        action={
          hardest !== undefined &&
          making &&
          canChange(making.training) && (
            <ExplainBetter
              about={hardest}
              company={company}
              cost={making.cost}
              trainingId={trainingId}
            />
          )
        }
        hard={hard}
      />
      <Helped helped={seen.helped} />
    </>
  );
}

type Making = Awaited<ReturnType<typeof readMaking>>;

function LessonsLink({ href, isDocument }: { href: string; isDocument: boolean }) {
  const t = useExtracted();

  return (
    <LearnLink className={buttonVariants({ size: "bar", variant: "ghost" })} href={href}>
      {isDocument
        ? t({
            description: "[navigation-action] Opens the words of a document people sign.",
            message: "Read it",
          })
        : t({
            description: "Opens the lessons of a course, to read or change.",
            message: "Lessons",
          })}
    </LearnLink>
  );
}

/** How a course goes, for whoever leads people who take it. Whoever only writes sees its lessons and nobody's record. */
async function Training({ params }: Pick<Props, "params">) {
  const [t, { company, seen: answer }, making] = await Promise.all([
    getExtracted(),
    readProgress({ params }),
    readMaking({ params }),
  ]);

  const { training: trainingId } = await params;
  const lessonsHref = getDraftPath({ company, trainingId });

  if (answer.status !== "ready") {
    return making ? redirect({ href: lessonsHref, locale: await getAppLocale() }) : notFound();
  }

  const seen = answer.data;
  const { keeper, languages, said, title, today } = seen;
  const hasLessons = Boolean(making?.training.editions.length);
  // People read and sign it, with no course around it.
  const isDocument = !hasLessons && Boolean(making?.training.policy);

  return (
    <PlaceChildPage
      actions={
        <>
          {(hasLessons || isDocument) && <LessonsLink href={lessonsHref} isDocument={isDocument} />}
          <Give
            company={company}
            from={{ what: { thing: { kind: "training", trainingId }, title } }}
            size="bar"
            today={today}
          />
        </>
      }
      back={{ href: getCompanyPath(company, "/courses"), label: t("Courses") }}
      title={title}
    >
      <Going company={company} making={making} seen={seen} />
      <Said said={said} />
      {(keeper !== null || languages.length > 0) && (
        <Keeper
          company={company}
          keeper={keeper}
          languages={languages}
          languagesHref={hasLessons ? lessonsHref : undefined}
          trainingId={trainingId}
        >
          {making && <SourceRows company={company} {...making.training} />}
        </Keeper>
      )}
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
