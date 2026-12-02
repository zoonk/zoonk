import { AuthGateScreen } from "@/components/auth-gate";
import { MainFinishedChapterMaps } from "@/components/learn/main-finished-chapter-map";
import { MainLearnProvider } from "@/components/learn/main-learn-provider";
import { MainStoryHost } from "@/components/session/main-story-host";
import { redirect } from "@/i18n/navigation";
import { getLearnerBuddy } from "@/lib/learn/learner-buddy";
import { ReadAgainAtDayEnd } from "@/lib/learn/read-again-at-day-end";
import { getReadAt } from "@/lib/learn/read-at";
import { getQuestionTutorViewer } from "@/lib/learn/tutor-viewer";
import { readLessonWritingRequest } from "@/lib/lessons/lesson-writing-href";
import { type LessonRequest } from "@/lib/lessons/use-lesson-writing";
import { LESSON_LIMIT_PARAM, readLessonLimitParam } from "@/lib/session/lesson-limit-param";
import { SESSION_BLOCK_PARAM, readSessionBlockParam } from "@/lib/session/session-block-param";
import { SESSION_GOAL_PARAM, readSessionGoalParam } from "@/lib/session/session-goal-param";
import {
  SESSION_STOPPED_PARAM,
  readSessionStoppedParam,
} from "@/lib/session/session-stopped-param";
import { withQuery } from "@/lib/with-query";
import { getFirstLessonWarmUp } from "@zoonk/core/lookahead/get-first-lesson-warm-up";
import { getLessonWaitingState } from "@zoonk/core/lookahead/get-lesson-waiting-state";
import { getLearningProfile } from "@zoonk/core/profile/get-learning-profile";
import { findAlternativeStudyBlock } from "@zoonk/core/sessions/alternative-study-block";
import { type NextStopFacts, getSessionPageView } from "@zoonk/core/sessions/get-session-page-view";
import { getStudyBlock } from "@zoonk/core/sessions/get-study-block";
import { getStudyBlockStory } from "@zoonk/core/sessions/get-study-block-story";
import { type LessonLimit } from "@zoonk/learn/_components/help-limit-notice";
import { type MindMapPlace, readMindMapPlace } from "@zoonk/learn/mind-maps/_utils/mind-map-urls";
import { DrawnMath } from "@zoonk/learn/rich-text/drawn-math";
import { type DayStep, type StudySession } from "@zoonk/learn/session/session-types";
import { safeAsync } from "@zoonk/utils/error";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { lang } from "next/root-params";
import { Suspense } from "react";
import { getAskedRunId, getNextStopLesson, getNotWritten } from "./next-step-lesson";
import { findActiveQuestionBlock, findMapReview, findOpenedBlock } from "./session-blocks";
import { SessionBlockClient, SessionNextStopClient } from "./session-client";
import { SessionEntryFallback } from "./session-entry-fallback";
import { SESSION_EXIT_HREF } from "./session-exit";
import { MapReviewView } from "./session-map-review";
import { SessionNotFound } from "./session-not-found";
import { type SessionFacts, SessionSummaryView } from "./session-summary";

type Props = PageProps<"/[lang]/session">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { robots: { follow: false, index: false }, title: t("Today") };
}

function SessionMain({ children }: { children: React.ReactNode }) {
  return <main className="bg-background flex min-h-dvh flex-col">{children}</main>;
}

/** What a story on this screen marks as seen, links to and plays from, for this learner. */
async function StoryHostView({ children }: { children: React.ReactNode }) {
  const [profile, buddy] = await Promise.all([getLearningProfile(), getLearnerBuddy()]);

  return (
    <MainStoryHost buddy={buddy} soundsEnabled={profile?.soundsEnabled ?? true}>
      {children}
    </MainStoryHost>
  );
}

type ScreenRequest = {
  limit: LessonLimit | null;
  place: MindMapPlace | null;
  request: LessonRequest;
};

const UNASKED: ScreenRequest = { limit: null, place: null, request: { status: "idle" } };

function readScreenRequest(search: Awaited<Props["searchParams"]>): ScreenRequest {
  return {
    limit: readLessonLimitParam(search[LESSON_LIMIT_PARAM]),
    place: readMindMapPlace(search),
    request: readLessonWritingRequest(search),
  };
}

async function NextStepView({
  alternative,
  day,
  facts,
  finished = null,
  next,
  screen,
  step,
}: {
  alternative: DayStep | null;
  day: Parameters<typeof SessionNextStopClient>[0]["day"];
  facts: SessionFacts;
  /** The finished task the address names: its story is read back before this screen. */
  finished?: { blockId: string; sessionId: string } | null;
  next: NextStopFacts | null;
  screen: ScreenRequest;
  step: DayStep;
}) {
  const lesson = getNextStopLesson({ ...screen, step });
  const notWritten = getNotWritten({ lesson, step, ...screen });

  const waitedId =
    lesson !== "ready" && !notWritten && step.kind === "learn" ? step.lessonId : null;

  // The card is optional: a deck that can't be read leaves the wait without it.
  const [{ data: warmUp }, waited, readAt, told, buddy] = await Promise.all([
    waitedId ? safeAsync(() => getFirstLessonWarmUp({ lessonId: waitedId })) : { data: null },
    waitedId ? getLessonWaitingState({ lessonId: waitedId }) : null,
    getReadAt(),
    finished ? getStudyBlockStory(finished) : null,
    getLearnerBuddy(),
  ]);

  return (
    <SessionMain>
      <ReadAgainAtDayEnd dayEndsAt={day.dayEndsAt} readAt={readAt} />
      <SessionNextStopClient
        alternative={lesson === "ready" ? null : alternative}
        buddy={buddy}
        day={day}
        generationId={getAskedRunId({ request: screen.request, step })}
        goalId={facts.goal.id}
        key={`${facts.goal.id}:${facts.localDate.toISOString()}:${step.position}`}
        lesson={lesson}
        lessonKind={waited?.status === "ready" ? waited.state.kind : "lesson"}
        notWritten={notWritten}
        readback={told?.status === "ready" ? told.story : null}
        step={step}
        stepRef={next?.ref.position === step.position ? next.ref : null}
        userId={facts.userId}
        warmUp={warmUp ?? null}
      />
    </SessionMain>
  );
}

async function SavedDayView({
  afterSkip,
  blockId,
  facts,
  next,
  requested,
  screen,
  session,
  stopped,
}: {
  afterSkip: boolean;
  blockId: string | null;
  facts: SessionFacts;
  next: NextStopFacts | null;
  screen: ScreenRequest;
  requested: boolean;
  session: StudySession;
  stopped: boolean;
}) {
  if (stopped) {
    return <SessionSummaryView facts={facts} requested={false} session={session} stopped />;
  }

  if (requested && session.state === "done") {
    return <SessionSummaryView facts={facts} requested session={session} stopped={false} />;
  }

  const review = findMapReview({ blockId, session });

  if (review) {
    return (
      <SessionMain>
        <MapReviewView
          block={review}
          goalId={facts.goal.id}
          place={screen.place}
          session={session}
        />
      </SessionMain>
    );
  }

  const opened = findOpenedBlock({ blockId, session });
  const active = findActiveQuestionBlock({ opened, session });

  if (active) {
    const [detail, tutor] = await Promise.all([
      getStudyBlock({ blockId: active.id, sessionId: session.id }),
      getQuestionTutorViewer(),
    ]);

    if (detail.status !== "ready") {
      return <SessionNotFound />;
    }

    return (
      <SessionMain>
        <DrawnMath content={detail.detail}>
          <SessionBlockClient
            detail={detail.detail}
            goal={facts.goal}
            session={session}
            tutor={tutor}
          />
        </DrawnMath>
      </SessionMain>
    );
  }

  const step = opened ?? session.blocks.find((block) => block.id === session.nextBlockId);

  if (!step) {
    if (afterSkip) {
      const locale = await lang();
      redirect({ href: "/today", locale });
    }

    return (
      <SessionSummaryView facts={facts} requested={requested} session={session} stopped={false} />
    );
  }

  const finished = session.blocks.find(
    (block) => block.id === blockId && block.status === "completed",
  );

  return (
    <NextStepView
      alternative={findAlternativeStudyBlock(session)}
      day={session}
      facts={facts}
      finished={finished ? { blockId: finished.id, sessionId: session.id } : null}
      next={next}
      screen={step.id === blockId ? screen : UNASKED}
      step={step}
    />
  );
}

async function SessionContent({ searchParams }: Pick<Props, "searchParams">) {
  // The root param, not `params`: a prefetch warms its caches with `params` still pending.
  const [language, search] = await Promise.all([lang(), searchParams]);
  const blockId = readSessionBlockParam(search[SESSION_BLOCK_PARAM]);
  const goalId = blockId ? null : readSessionGoalParam(search[SESSION_GOAL_PARAM]);

  const result = await getSessionPageView({
    showsMapReview: true,
    ...(blockId ? { blockId } : {}),
    ...(goalId ? { goalId } : {}),
  });

  if (result.status === "unauthorized") {
    return <AuthGateScreen next={withQuery("/session", search)} />;
  }

  if (result.status === "noGoal") {
    redirect({ href: "/start", locale: language });
  }

  if (result.status !== "ready" && result.status !== "unstarted") {
    redirect({ href: SESSION_EXIT_HREF, locale: language });
    return null;
  }

  if (result.status === "ready") {
    return (
      <SavedDayView
        afterSkip={search.afterSkip === "1"}
        blockId={blockId}
        facts={result}
        next={result.next}
        requested={search.summary === "1"}
        screen={readScreenRequest(search)}
        session={result.session}
        stopped={readSessionStoppedParam(search[SESSION_STOPPED_PARAM])}
      />
    );
  }

  const step = result.day.blocks.find((block) => block.position === result.day.nextPosition);

  if (!step) {
    redirect({ href: SESSION_EXIT_HREF, locale: language });
    return null;
  }

  return (
    <NextStepView
      alternative={findAlternativeStudyBlock(result.day)}
      day={result.day}
      facts={result}
      next={result.next}
      screen={UNASKED}
      step={step}
    />
  );
}

/** Its frame is static: a tap draws the tapped step at once from what the previous screen held (`SessionEntryFallback`). */
export default function SessionPage({ searchParams }: Props) {
  return (
    <MainLearnProvider>
      <MainFinishedChapterMaps>
        <Suspense
          fallback={
            <SessionMain>
              <SessionEntryFallback />
            </SessionMain>
          }
        >
          <StoryHostView>
            <SessionContent searchParams={searchParams} />
          </StoryHostView>
        </Suspense>
      </MainFinishedChapterMaps>
    </MainLearnProvider>
  );
}
