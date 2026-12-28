import { hasSessionCookie } from "@zoonk/auth/cookies";
import { getTodayBrandNews } from "@zoonk/core/brands/following/list-followed-brands";
import { listCurrentUserGoalPaths } from "@zoonk/core/goals/list-current-user-goals";
import { getPageMission } from "@zoonk/core/people/mission/get-page-mission";
import { getUnfinishedOnboardingDraft } from "@zoonk/core/view-models/onboarding/get-unfinished-onboarding-draft";
import {
  CURRENT_ROW_CLASS,
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSectionTitle } from "@zoonk/learn/_components/page";
import { TodayPageHeader, TodayPractice } from "@zoonk/learn/today/today-at-rest";
import { TodayShell } from "@zoonk/learn/today/today-shell";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { PlayIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { BrandNews } from "../brands/brand-row";
import { AuthGatePage } from "../components/auth-gate";
import { LessonPlayerPreload } from "../explain/lazy-lesson-player";
import { LearnNotFound } from "../frame/learn-not-found";
import { getAppLocale } from "../i18n/locale";
import { type RouteProps } from "../i18n/route-props";
import { readLearnerSummary } from "../lib/learner/read-learner-summary";
import { getMenu } from "../lib/menu";
import { readReadyLessons } from "../lib/ready-lessons/read-ready-lessons";
import { LazyStartClient, LazyStartClientOnRead } from "../onboarding/lazy-start-client";
import { DRAFT_PARAM } from "../onboarding/start-params";
import { loadStartView } from "../onboarding/start-view";
import { LazyReminderGoalNotice, LazyTodayClient } from "./lazy-today-client";
import { PrefetchStudyFrame } from "./prefetch-study-frame";
import { type ReminderGoal } from "./reminder-goal-notice";
import { TodayGoalPaused } from "./today-goal-paused";
import { TodayPageMission } from "./today-page-mission";
import { TodaySetup } from "./today-setup";
import { loadTodayScreen } from "./today-view";
import { type UnfinishedGoal, UnfinishedGoalNotice } from "./unfinished-goal-notice";
import { nextLessonHref } from "./written-lesson-href";

export async function getTodayMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Today") };
}

type Explanation = { id: string; title: string };

const EXPLANATION_TITLE_ID = "today-quick-explanation-title";

/**
 * One row the learner taps to pick the explanation up, highlighted like Today's next row: the goal
 * box under it keeps the page's one filled button.
 */
async function ExplanationContinue({ explanation }: { explanation: Explanation }) {
  const t = await getExtracted();

  return (
    <section aria-labelledby={EXPLANATION_TITLE_ID} className="flex flex-col gap-1">
      <PageSectionTitle id={EXPLANATION_TITLE_ID}>{t("Quick explanation")}</PageSectionTitle>
      <LessonPlayerPreload />
      <ListGroup>
        <ListRowLink className={CURRENT_ROW_CLASS} href={`/explain/${explanation.id}`} prefetch>
          <ListRowLeading>
            <ListRowIcon>
              <PlayIcon />
            </ListRowIcon>
          </ListRowLeading>
          <ListRowContent>
            <ListRowTitle>{explanation.title}</ListRowTitle>
            <ListRowDescription>{t("Continue")}</ListRowDescription>
          </ListRowContent>
        </ListRowLink>
      </ListGroup>
    </section>
  );
}

async function loadOpenExplanation(): Promise<Explanation | null> {
  const list = await listCurrentUserGoalPaths();

  const explanation = list?.goals.findLast(
    (goal) => goal.kind === "explain" && goal.status !== "completed" && goal.status !== "archived",
  );

  return explanation ? { id: explanation.id, title: explanation.title } : null;
}

async function UnfinishedGoalOffer({ goal }: { goal: Promise<UnfinishedGoal | null> }) {
  const unfinished = await goal;
  return unfinished && <UnfinishedGoalNotice goal={unfinished} />;
}

/** The complete no-goal display can prefetch; starting a goal still claims its fresh limit. */
async function loadFirstGoalView(draftId: string | null) {
  "use cache: private";

  const [start, explanation, summary, page] = await Promise.all([
    loadStartView(draftId),
    loadOpenExplanation(),
    readLearnerSummary(),
    getPageMission(),
  ]);

  return {
    explanation,
    pageMission: page.status === "ready" ? page.pageMission : null,
    places: summary?.places,
    start,
  };
}

async function TodayFirstGoal({
  draftId,
  unfinished,
}: {
  draftId?: string;
  unfinished?: React.ReactNode;
}) {
  const [t, { start, explanation, pageMission, places }, readyLessons] = await Promise.all([
    getExtracted(),
    loadFirstGoalView(draftId ?? null),
    readReadyLessons(),
  ]);

  const history = places && (places.lessons || places.mistakes);
  const { allowance, buddy, canAttach, draft, goalLimit, needsAccount } = start;
  const Client = draft?.status === "understood" ? LazyStartClientOnRead : LazyStartClient;

  return (
    <Client
      allowance={allowance}
      learnerBuddy={buddy}
      canAttach={canAttach}
      defaultGoal=""
      embedded
      entryNotice={unfinished}
      goalLimit={goalLimit}
      header={
        <>
          <TodayPageHeader title={t("Today")} />
          {explanation && <ExplanationContinue explanation={explanation} />}
          {pageMission && <TodayPageMission mission={pageMission} />}
          {history && (
            <TodayPractice
              className="min-[72rem]:flex"
              lessons={places.lessons}
              lessonsHref={getMenu("lessons").url}
              mistakes={places.mistakes}
              mistakesHref={getMenu("mistakes").url}
            />
          )}
        </>
      }
      initialDraft={draft}
      keepsTitle={explanation !== null || pageMission !== null || history}
      needsAccount={needsAccount}
      planId={null}
      readyLessons={readyLessons}
    />
  );
}

/** The plan is still in the account, so this leads back to it instead of a first goal built again as a guest. */
async function TodaySessionEnded() {
  const t = await getExtracted();

  return (
    <AuthGatePage
      description={t("Your next lessons, reviews and practice for your goal.")}
      ended
      next="/today"
      title={t("Today")}
    />
  );
}

/**
 * A reminder's link names the goal with learning left; Today stays on the active goal and offers
 * that one only while it's another of the learner's active goals. Switching is their click.
 */
async function findReminderGoal(goalParam: unknown): Promise<ReminderGoal | null> {
  const goalId = uuidSchema().safeParse(goalParam).data;

  if (!goalId) {
    return null;
  }

  const list = await listCurrentUserGoalPaths();
  const goal = list?.goals.find((candidate) => candidate.id === goalId);

  return goal?.status === "active" && !goal.isActive
    ? { id: goal.id, title: goal.displayName }
    : null;
}

async function TodayContent({ searchParams }: Pick<RouteProps, "searchParams">) {
  const query = await searchParams;

  const unfinishedGoal = getUnfinishedOnboardingDraft();

  const [result, reminderGoal, brandNews] = await Promise.all([
    loadTodayScreen(),
    findReminderGoal(query.goal),
    getAppLocale().then((language) => getTodayBrandNews({ language })),
  ]);

  const reminder = reminderGoal && <LazyReminderGoalNotice goal={reminderGoal} />;

  // The box would jump if the offer arrived above it later. A study day can stream it separately.
  const offer = <UnfinishedGoalOffer goal={unfinishedGoal} />;
  const unfinished = <Suspense>{offer}</Suspense>;

  // With no set to show, the card leads the page.
  const banner = (
    <>
      {reminder}
      {unfinished}
    </>
  );

  if (result.status === "noGoal") {
    // Only a refresh of the offered goal keeps its reading. Back edits it in the box.
    const draft = query[DRAFT_PARAM] ? await unfinishedGoal : null;

    if (draft && draft.draftId === query[DRAFT_PARAM]) {
      return <TodayFirstGoal draftId={draft.draftId} />;
    }

    return <TodayFirstGoal unfinished={offer} />;
  }

  // A cookie without a session behind it is a learner whose session ended, not someone new.
  if (result.status === "unauthorized" && hasSessionCookie(await cookies())) {
    return <TodaySessionEnded />;
  }

  if (result.status === "unauthorized") {
    return <TodayFirstGoal />;
  }

  if (result.status === "goalNotActive") {
    return <TodayGoalPaused banner={banner} />;
  }

  if (result.status === "preparing") {
    return <TodaySetup banner={banner} goalId={result.goal.id} />;
  }

  if (result.status !== "ready") {
    return <LearnNotFound bar={null} />;
  }

  const { today } = result.data;
  const lessonHref = nextLessonHref(today);

  return (
    <>
      <PrefetchStudyFrame goalId={today.goal.id} lessonHref={lessonHref} />
      <Suspense fallback={<TodayShell />}>
        <LazyTodayClient
          banner={reminder}
          data={result.data}
          news={brandNews && <BrandNews brand={brandNews} />}
          key={today.goal.id}
          readAt={result.readAt}
          unfinishedGoal={unfinished}
        />
      </Suspense>
      {lessonHref && <LessonPlayerPreload />}
    </>
  );
}

export function TodayPage({ searchParams }: RouteProps) {
  return (
    <Suspense fallback={<TodayShell />}>
      <TodayContent searchParams={searchParams} />
    </Suspense>
  );
}
