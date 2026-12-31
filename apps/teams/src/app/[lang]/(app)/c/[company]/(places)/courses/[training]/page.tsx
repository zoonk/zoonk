import { ExplainBetter } from "@/components/courses/ask-for-change";
import { canChange } from "@/components/courses/can-change";
import { DraftPage } from "@/components/courses/draft/draft-page";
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
import { ToTeach } from "@/components/results/to-teach";
import { WriteTo } from "@/components/results/write-to";
import { getCompanyPath } from "@/lib/company-paths";
import { getProgress, getProgressNames } from "@/lib/lead-reads";
import { getMyCompany } from "@/lib/my-company";
import { getTraining, getWritingCost } from "@/lib/my-trainings";
import { missing } from "@/lib/ready-or-missing";
import { getDraftPath, getTaughtPath } from "@/lib/training-paths";
import { getWritten } from "@/lib/written-reads";
import { findWhoseDay } from "@zoonk/core/teams/results/_utils/whose-day";
import { LearnLink } from "@zoonk/learn/learn-link";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { buttonVariants } from "@zoonk/ui/components/button";
import { type Metadata } from "next";
import { useExtracted } from "next-intl";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/courses/[training]">;

async function readProgress({ params }: Pick<Props, "params">) {
  const { company, training: trainingId } = await params;
  return { company, seen: await getProgress({ company, trainingId }) };
}

/** Anybody else who leads sees how the course goes, and nothing of how it's made. */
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

const SMALL_TEAM = 20;

type Seen = Extract<Awaited<ReturnType<typeof getProgress>>, { status: "ready" }>["data"];

async function readWhoHasIt(company: string, seen: Seen) {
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

  const written = await getWritten({ company, id: trainingId, kind: "training" });

  const thing = {
    ...findWhoseDay([...started.data.people, ...notYet.data.people], today),
    id: trainingId,
    kind: "training" as const,
    minutes: null,
    title,
  };

  return { thing, wrote: written.status === "ready" ? written.data : [] };
}

const STATE_ORDER = { done: 2, notYet: 1, started: 0 } as const;

type Named = { dueOn: Date | null; state: keyof typeof STATE_ORDER };

function byStateThenDay(a: Named, b: Named): number {
  const toDay = ({ dueOn, state }: Named) =>
    dueOn && state !== "done" ? dueOn.getTime() : Number.MAX_SAFE_INTEGER;

  return STATE_ORDER[a.state] - STATE_ORDER[b.state] || toDay(a) - toDay(b);
}

async function readSmallTeam(company: string, { people: count, trainingId }: Seen) {
  if (count === 0 || count > SMALL_TEAM) {
    return null;
  }

  const names = await getProgressNames({ company, trainingId });

  return names.status === "ready" ? names.data.people.toSorted(byStateThenDay) : null;
}

/** One read for the page and the tab's name: whichever came first would hold back the other. */
async function readPage({ params }: Pick<Props, "params">) {
  const [{ company, seen }, making] = await Promise.all([
    readProgress({ params }),
    readMaking({ params }),
  ]);

  const [whoHasIt, team] =
    seen.status === "ready"
      ? await Promise.all([readWhoHasIt(company, seen.data), readSmallTeam(company, seen.data)])
      : [null, null];

  return { company, making, seen, team, whoHasIt };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [t, { making, seen }] = await Promise.all([getExtracted(), readPage({ params })]);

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

function Going({
  company,
  making,
  seen,
  team,
  whoHasIt,
}: Omit<Awaited<ReturnType<typeof readPage>>, "seen"> & { seen: Seen }) {
  const { canTeach, hard, today, trainingId } = seen;
  const [hardest] = hard;

  return (
    <>
      <Progress company={company} {...seen} />
      <News company={company} news={seen.news} trainingId={trainingId} />
      {whoHasIt &&
        (seen.isInPerson ? (
          <ToTeach company={company} isOnItsPage thing={whoHasIt.thing} today={today} />
        ) : (
          <WriteTo company={company} isOnItsPage today={today} {...whoHasIt} />
        ))}
      {team && <ProgressNames company={company} people={team} today={today} />}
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

/** Whoever only writes sees its lessons and nobody's record. */
async function Training({ params }: Pick<Props, "params">) {
  const [t, { company, making, seen: answer, team, whoHasIt }, { training: trainingId }] =
    await Promise.all([getExtracted(), readPage({ params }), params]);

  const lessonsHref = getDraftPath({ company, trainingId });

  if (making?.training.state === "draft" && making.training.editions.length > 0) {
    const mine = await getMyCompany(params);
    return <DraftPage color={mine?.color ?? null} company={company} training={making.training} />;
  }

  if (answer.status !== "ready") {
    return making ? redirect({ href: lessonsHref, locale: await getAppLocale() }) : missing();
  }

  const seen = answer.data;
  const { keeper, languages, lawGiving: law, said, title, today } = seen;
  const hasLessons = Boolean(making?.training.editions.length);
  const isDocument = !hasLessons && Boolean(making?.training.policy);

  return (
    <PlaceChildPage
      actions={
        <>
          {(hasLessons || isDocument) && <LessonsLink href={lessonsHref} isDocument={isDocument} />}
          <Give
            company={company}
            from={{ what: { law, thing: { kind: "training", trainingId }, title } }}
            size="bar"
            today={today}
          />
        </>
      }
      back={{ href: getCompanyPath(company, "/courses"), label: t("Courses") }}
      title={title}
    >
      <Going company={company} making={making} seen={seen} team={team} whoHasIt={whoHasIt} />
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

export default async function TrainingPage({ params }: Props) {
  const t = await getExtracted();

  return (
    <Suspense fallback={<PlaceChildPageSkeleton back={t("Courses")} />}>
      <Training params={params} />
    </Suspense>
  );
}
