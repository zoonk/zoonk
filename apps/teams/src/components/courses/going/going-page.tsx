import { ExplainBetter } from "@/components/courses/ask-for-change";
import { canChange } from "@/components/courses/can-change";
import { CourseMenu } from "@/components/courses/course-menu";
import { DocumentToSign } from "@/components/courses/course-signing";
import { LessonCards } from "@/components/courses/draft/lesson-cards";
import { listToSettle } from "@/components/courses/draft/list-to-settle";
import { SettleNext } from "@/components/courses/draft/settle-next";
import { SettleStillRight } from "@/components/courses/draft/settle-still-right";
import { type SeenTraining } from "@/components/courses/seen-training";
import { Give } from "@/components/give/give";
import { ThingHead } from "@/components/look/thing-head";
import { getCompanyPath } from "@/lib/company-paths";
import { getKeptCourse } from "@/lib/keep-right";
import { getSituations } from "@/lib/my-practice";
import {
  getCourseChanges,
  getDocuments,
  getLessonsToAdd,
  getNotes,
  getPoints,
  getWritingCost,
} from "@/lib/my-trainings";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getClassPath } from "@/lib/required-paths";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { useExtracted } from "next-intl";
import { getExtracted } from "next-intl/server";
import { listToAdd } from "../list-to-add";
import { AboutIt } from "./about-it";
import { GoingHead } from "./going-head";
import { KeptLessons } from "./kept-lessons";
import { Remind } from "./remind";
import { type SeenProgress } from "./seen-progress";
import { PeopleFaces, TeamBars } from "./who-has-it";

/** What whoever writes needs to change it, or settle what changed. */
async function readChanging(company: string, training: SeenTraining) {
  const trainingId = training.id;
  const isUpdated = (training.editions[0]?.waiting ?? 0) > 0;

  const [cost, situations, documents, points, changes] = await Promise.all([
    getWritingCost(company).then(readyOrMissing),
    getSituations(company).then(readyOrMissing),
    getDocuments(company).then(readyOrMissing),
    training.left.openPoints > 0
      ? getPoints({ company, trainingId }).then((seen) => readyOrMissing(seen).points)
      : [],
    isUpdated ? getCourseChanges({ company, trainingId }).then(readyOrMissing) : null,
  ]);

  const pointIds = listToAdd(points).map(({ id }) => id);

  return {
    changes,
    cost,
    points,
    signable: documents.filter(({ isWhole }) => isWhole).map(({ id, title }) => ({ id, title })),
    situations,
    toWrite: pointIds.length > 0 ? await getLessonsToAdd({ company, pointIds, trainingId }) : null,
  };
}

/** Whoever leads people may answer a note only where it was sent to them. */
async function readNotes(company: string, trainingId: string) {
  const notes = await getNotes(company);

  return (notes.status === "ready" ? notes.data : [])
    .filter((note) => note.trainingId === trainingId && note.answer === null)
    .map(({ from, id, lesson, words }) => ({ from, id, lesson: lesson?.title ?? null, words }));
}

function LessonsSection({ children }: { children: React.ReactNode }) {
  const t = useExtracted();

  return (
    <PageSection>
      <PageSectionTitle>
        {t({ description: "Title of a page with the lessons of a course.", message: "Lessons" })}
      </PageSectionTitle>
      {children}
    </PageSection>
  );
}

function Lessons({ company, training }: { company: string; training: SeenTraining }) {
  const { editions, id, policy } = training;

  if (editions.length === 0) {
    return policy && <DocumentToSign company={company} policy={policy} trainingId={id} />;
  }

  return (
    <LessonsSection>
      <LessonCards company={company} training={training} />
    </LessonsSection>
  );
}

type OfSeen = {
  company: string;
  /** Nothing new is given or sent there. */
  isClosed: boolean;
  seen: SeenProgress;
};

/** A course nobody has waits to be given. One people have, for whoever still has it. */
function GoingBar({ company, isClosed, seen }: OfSeen) {
  const t = useExtracted();
  const { dueOn, isGoing, isInPerson, people, toRemind, trainingId } = seen;

  if (isClosed) {
    return null;
  }

  if (people === 0 && !isGoing) {
    return (
      <BottomBar>
        <BottomBarActions>
          <GiveIt company={company} isMain seen={seen} />
        </BottomBarActions>
      </BottomBar>
    );
  }

  if (toRemind.people === 0) {
    return null;
  }

  return (
    <BottomBar>
      <BottomBarActions>
        {isInPerson ? (
          <EnterLink href={getClassPath({ by: dueOn, company, trainingId })}>
            {t({
              description:
                "[navigation-action] Opens the page where somebody records a training a person taught in a room: the day, the place and who was there.",
              message: "Record a class",
            })}
          </EnterLink>
        ) : (
          <Remind company={company} toRemind={toRemind} trainingId={trainingId} />
        )}
      </BottomBarActions>
    </BottomBar>
  );
}

function GiveIt({
  company,
  isMain = false,
  seen: { lawGiving: law, picture, title, today, trainingId },
}: Pick<OfSeen, "company" | "seen"> & { isMain?: boolean }) {
  return (
    <Give
      company={company}
      from={{ what: { law, picture, thing: { kind: "training", trainingId }, title } }}
      isMain={isMain}
      size="bar"
      today={today}
    />
  );
}

/** Who has it, then what it teaches, with everything else about it at the side. */
function Going({
  about,
  children,
  company,
  seen: { teams, today, trainingId, who },
}: {
  about: React.ReactNode;
  children?: React.ReactNode;
  company: string;
  seen: SeenProgress;
}) {
  return (
    <div className="grid gap-9 xl:grid-cols-[minmax(0,1fr)_18rem] xl:gap-x-14">
      <div className="flex min-w-0 flex-col gap-9">
        {who && who.length > 0 && <PeopleFaces company={company} today={today} who={who} />}
        {teams && (
          <TeamBars company={company} teams={teams} today={today} trainingId={trainingId} />
        )}
        {children}
      </div>
      {about}
    </div>
  );
}

type OfCourse = { color: string | null; company: string; isClosed: boolean };

async function getBack(company: string) {
  const t = await getExtracted();
  return { href: getCompanyPath(company, "/courses"), label: t("Courses") };
}

/** For whoever leads people and writes nothing: how it goes, and nothing of how it's made. */
export async function LedPage({
  color,
  company,
  isClosed,
  seen,
}: OfCourse & { seen: SeenProgress }) {
  const { keeper, trainingId } = seen;

  const [back, notes, kept] = await Promise.all([
    getBack(company),
    readNotes(company, trainingId),
    keeper?.canSay ? getKeptCourse({ company, trainingId }) : null,
  ]);

  return (
    <PlaceChildPage
      actions={!isClosed && seen.people > 0 && <GiveIt company={company} seen={seen} />}
      back={back}
      bar={!keeper?.canSay && <GoingBar company={company} isClosed={isClosed} seen={seen} />}
      header={<GoingHead color={color} company={company} seen={seen} />}
    >
      {kept && (
        <SettleStillRight
          company={company}
          cost={null}
          fixer={kept.fixer}
          trainingId={trainingId}
        />
      )}
      <Going
        about={<AboutIt company={company} making={null} notes={notes} seen={seen} />}
        company={company}
        seen={seen}
      >
        {kept && (
          <LessonsSection>
            <KeptLessons company={company} lessons={kept.lessons} trainingId={trainingId} />
          </LessonsSection>
        )}
      </Going>
    </PlaceChildPage>
  );
}

/** For whoever writes: its lessons and what's left to settle too. Whoever leads nobody sees no record. */
export async function MadePage({
  color,
  company,
  isClosed,
  making,
  seen,
}: OfCourse & { making: SeenTraining; seen: SeenProgress | null }) {
  const { id: trainingId, picture, title } = making;

  const [back, { changes, cost, points, toWrite, ...parts }, notes] = await Promise.all([
    getBack(company),
    readChanging(company, making),
    readNotes(company, trainingId),
  ]);

  const items = listToSettle(making, { changes, isAskedIfRight: seen?.keeper?.canSay, points });
  const [hardest] = seen?.hard ?? [];

  const lessons = <Lessons company={company} training={making} />;

  const explain = hardest !== undefined && canChange(making) && (
    <ExplainBetter about={hardest} company={company} cost={cost} trainingId={trainingId} />
  );

  return (
    <PlaceChildPage
      actions={
        <>
          {seen && !isClosed && seen.people > 0 && <GiveIt company={company} seen={seen} />}
          <CourseMenu company={company} parts={{ cost, ...parts }} training={making} />
        </>
      }
      back={back}
      bar={
        seen && items.length === 0 && <GoingBar company={company} isClosed={isClosed} seen={seen} />
      }
      header={
        seen ? (
          <GoingHead color={color} company={company} seen={seen} />
        ) : (
          <ThingHead ground={{ company: color }} picture={picture} title={title} />
        )
      }
    >
      <SettleNext
        company={company}
        cost={cost}
        items={items}
        toWrite={toWrite}
        trainingId={trainingId}
      />
      {seen ? (
        <Going
          about={
            <AboutIt
              company={company}
              hardAction={explain}
              making={making}
              notes={notes}
              seen={seen}
            />
          }
          company={company}
          seen={seen}
        >
          {lessons}
        </Going>
      ) : (
        lessons
      )}
    </PlaceChildPage>
  );
}
