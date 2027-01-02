import { hasSessionCookie } from "@zoonk/auth/cookies";
import { getTodayBrandNews } from "@zoonk/core/brands/following/list-followed-brands";
import { listCurrentUserGoalPaths } from "@zoonk/core/goals/list-current-user-goals";
import { getPageMission } from "@zoonk/core/people/mission/get-page-mission";
import { getLearnAdmission } from "@zoonk/core/view-models/learn/get-learn-admission";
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
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { HomePageHeader } from "@zoonk/learn/home/home-at-rest";
import { HomeShell } from "@zoonk/learn/home/home-shell";
import { type SafeReturn, safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { PlayIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { cookies } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { Suspense } from "react";
import { BrandNews } from "../brands/brand-row";
import { AuthGatePage } from "../components/auth-gate";
import { LessonPlayerPreload } from "../explain/lazy-lesson-player";
import { LearnNotFound } from "../frame/learn-not-found";
import { getAppLocale } from "../i18n/locale";
import { type RouteProps } from "../i18n/route-props";
import { readReadyLessons } from "../lib/ready-lessons/read-ready-lessons";
import { LazyStartClient, LazyStartClientOnRead } from "../onboarding/lazy-start-client";
import { DRAFT_PARAM } from "../onboarding/start-params";
import { loadStartView } from "../onboarding/start-view";
import { FirstGoalPageMission } from "./first-goal-page-mission";
import { HomeGoalPaused } from "./home-goal-paused";
import { HomeFromRead, HomeReadProvider } from "./home-read";
import { HomeSetup } from "./home-setup";
import { loadHome, loadPickedStage } from "./home-view";
import { LazyReminderGoalNotice } from "./lazy-home-client";
import { PrefetchStudyFrame } from "./prefetch-study-frame";
import { type ReminderGoal } from "./reminder-goal-notice";
import { readStageParam } from "./stage-param";
import { type UnfinishedGoal, UnfinishedGoalRow } from "./unfinished-goal-row";
import { nextLessonHref } from "./written-lesson-href";

async function getPageName() {
  const t = await getExtracted();

  return t({
    description: "The name of the app's home, where the learner's next lesson is. A verb.",
    id: "learnPage",
    message: "Learn",
  });
}

export async function getLearnMetadata(): Promise<Metadata> {
  return { title: await getPageName() };
}

type Explanation = { id: string; title: string };

const EXPLANATION_TITLE_ID = "home-quick-explanation-title";

/**
 * One row the learner taps to pick the explanation up, highlighted as a list's current one is: the goal
 * box under it keeps the page's one filled button.
 */
async function ExplanationContinue({ explanation }: { explanation: Explanation }) {
  const t = await getExtracted();

  return (
    <PageSection aria-labelledby={EXPLANATION_TITLE_ID}>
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
    </PageSection>
  );
}

async function loadOpenExplanation(): Promise<Explanation | null> {
  const list = await listCurrentUserGoalPaths();

  const explanation = list?.goals.findLast(
    (goal) => goal.kind === "explain" && goal.status !== "completed" && goal.status !== "archived",
  );

  return explanation ? { id: explanation.id, title: explanation.title } : null;
}

/** Learn is whole without the offer, so one that can't be read is left out. */
async function UnfinishedGoalOffer({
  goal,
  leads = false,
}: {
  goal: Promise<SafeReturn<UnfinishedGoal | null>>;
  leads?: boolean;
}) {
  const { data: unfinished, error } = await goal;

  if (error) {
    unstable_rethrow(error);
    logWarning("Unfinished goal failed to load; Learn leaves its offer out", error);
  }

  return unfinished && <UnfinishedGoalRow goal={unfinished} leads={leads} />;
}

/** The complete no-goal display can prefetch; starting a goal still claims its fresh limit. */
async function loadFirstGoalView(draftId: string | null) {
  "use cache: private";

  const [start, explanation, page] = await Promise.all([
    loadStartView(draftId),
    loadOpenExplanation(),
    getPageMission(),
  ]);

  return { explanation, pageMission: page.status === "ready" ? page.pageMission : null, start };
}

async function FirstGoal({
  draftId,
  unfinished,
}: {
  draftId?: string;
  unfinished?: React.ReactNode;
}) {
  const [title, { start, explanation, pageMission }, readyLessons] = await Promise.all([
    getPageName(),
    loadFirstGoalView(draftId ?? null),
    readReadyLessons(),
  ]);

  const { allowance, buddy, canAttach, draft, goalLimit, hasSession, needsAccount } = start;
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
          <HomePageHeader title={title} />
          {explanation && <ExplanationContinue explanation={explanation} />}
          {pageMission && <FirstGoalPageMission mission={pageMission} />}
        </>
      }
      initialDraft={draft}
      isVisitor={!hasSession}
      keepsTitle={explanation !== null}
      needsAccount={needsAccount}
      planId={null}
      readyLessons={readyLessons}
    />
  );
}

/** The plan is still in the account, so this leads back to it instead of a first goal built again as a guest. */
async function SessionEnded() {
  return <AuthGatePage ended next="/learn" title={await getPageName()} />;
}

/**
 * A reminder's link names the goal with learning left; Learn stays on the active goal and offers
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

/**
 * Learn itself, which every one of its addresses shows: links to many stages load it once, and each
 * brings only its own stage.
 */
async function LearnRead({ children }: { children: React.ReactNode }) {
  const [result, brandNews] = await Promise.all([
    loadHome(),
    getAppLocale().then((language) => getTodayBrandNews({ language })),
  ]);

  if (result.status !== "ready") {
    return children;
  }

  const { data, readAt } = result;
  const lessonHref = nextLessonHref(data.learn);

  return (
    <>
      <PrefetchStudyFrame goalId={data.learn.goal.id} lessonHref={lessonHref} />
      <HomeReadProvider
        data={data}
        news={brandNews && <BrandNews brand={brandNews} />}
        readAt={readAt}
        unfinishedGoal={
          <Suspense>
            <UnfinishedGoalOffer goal={safeAsync(getUnfinishedOnboardingDraft)} />
          </Suspense>
        }
      >
        {children}
      </HomeReadProvider>
      {lessonHref && <LessonPlayerPreload />}
    </>
  );
}

async function LearnContent({ searchParams }: Pick<RouteProps, "searchParams">) {
  const query = await searchParams;

  const [admission, reminderGoal] = await Promise.all([
    getLearnAdmission(),
    findReminderGoal(query.goal),
  ]);

  const reminder = reminderGoal && <LazyReminderGoalNotice goal={reminderGoal} />;

  if (admission.status === "admitted") {
    const { goalId } = admission;
    const picked = await loadPickedStage({ goalId, stageId: readStageParam(query) });

    return (
      <Suspense fallback={<HomeShell />}>
        <HomeFromRead banner={reminder} goalId={goalId} picked={picked} />
      </Suspense>
    );
  }

  // It keeps its error until it's read: a promise that rejects before anything awaits it can end a Vercel server.
  const unfinishedGoal = safeAsync(getUnfinishedOnboardingDraft);

  // The box would jump if the offer arrived above it later. Learn can stream it separately.
  const offer = <UnfinishedGoalOffer goal={unfinishedGoal} leads />;

  const banner = (
    <>
      {reminder}
      <Suspense>{offer}</Suspense>
    </>
  );

  if (admission.status === "noGoal") {
    // Only a refresh of the offered goal keeps its reading. Back edits it in the box.
    if (query[DRAFT_PARAM]) {
      const { data: draft, error } = await unfinishedGoal;

      if (error) {
        throw error;
      }

      if (draft?.draftId === query[DRAFT_PARAM]) {
        return <FirstGoal draftId={draft.draftId} />;
      }
    }

    return <FirstGoal unfinished={offer} />;
  }

  // A cookie without a session behind it is a learner whose session ended, not someone new.
  if (admission.status === "unauthorized" && hasSessionCookie(await cookies())) {
    return <SessionEnded />;
  }

  if (admission.status === "unauthorized") {
    return <FirstGoal />;
  }

  if (admission.status === "goalNotActive") {
    return <HomeGoalPaused banner={banner} />;
  }

  if (admission.status === "preparing") {
    return <HomeSetup banner={banner} goalId={admission.goalId} />;
  }

  return <LearnNotFound bar={null} />;
}

export function LearnLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<HomeShell />}>
      <LearnRead>{children}</LearnRead>
    </Suspense>
  );
}

export function LearnPage({ searchParams }: RouteProps) {
  return (
    <Suspense fallback={<HomeShell />}>
      <LearnContent searchParams={searchParams} />
    </Suspense>
  );
}
