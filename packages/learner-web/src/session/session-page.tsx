import { getActiveGoalId } from "@zoonk/core/goals/get-active-goal-id";
import { getLessonWaitingState } from "@zoonk/core/lookahead/get-lesson-waiting-state";
import { getLearningProfile } from "@zoonk/core/profile/get-learning-profile";
import { getStudyBlock } from "@zoonk/core/sessions/get-study-block";
import { getStudyBlockStory } from "@zoonk/core/sessions/get-study-block-story";
import { getGoalNext } from "@zoonk/core/stops/get-goal-next";
import { type GoalNext, type GoalStop } from "@zoonk/core/stops/goal-next-contract";
import { getLearnerSession } from "@zoonk/core/users/get-session";
import { DrawnMath } from "@zoonk/learn/rich-text/drawn-math";
import { type StudyBlockDetail } from "@zoonk/learn/session/session-types";
import { canStartStop, findSetStop, getNextStops, getUpNext } from "@zoonk/learn/session/set-stops";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { lang } from "next/root-params";
import { Suspense } from "react";
import { AuthGateScreen } from "../components/auth-gate";
import { LazyReadyLessons } from "../components/learn/lazy-ready-lessons";
import { LearnerProvider } from "../components/learn/learner-provider";
import { StoryHostView } from "../components/session/story-host-view";
import { redirect } from "../i18n/navigation";
import { type RouteProps } from "../i18n/route-props";
import { getLearnerBuddy } from "../lib/learn/learner-buddy";
import { getQuestionTutorViewer } from "../lib/learn/tutor-viewer";
import { getStudyTimeZone } from "../lib/learner/learner-clock";
import { STUDY_SESSION_PARAM } from "../lib/lessons/lesson-player-params";
import {
  NO_READY_LESSONS,
  readFirstLessonReadyLessons,
} from "../lib/ready-lessons/read-ready-lessons";
import { LESSON_LIMIT_PARAM, readLessonLimitParam } from "../lib/session/lesson-limit-param";
import { SESSION_BLOCK_PARAM, readUuidParam } from "../lib/session/session-block-param";
import { SESSION_GOAL_PARAM } from "../lib/session/session-goal-param";
import {
  SESSION_STOP_PARAM,
  SESSION_STORY_PARAM,
  SESSION_WRITING_PARAM,
  readSessionStopParam,
  readStopWaitParam,
} from "../lib/session/session-stop-param";
import { LazySessionNext } from "./lazy-session-parts";
import {
  getAskedRunId,
  getNextStopLesson,
  getNotWritten,
  readAskedLesson,
} from "./next-stop-lesson";
import { SessionBlockClient } from "./session-client";
import { SESSION_EXIT_HREF } from "./session-exit";
import { SessionSkeleton } from "./session-skeleton";

type Props = RouteProps;

type Search = Awaited<Props["searchParams"]>;

type NamedBlock = { blockId: string; sessionId: string };

export async function getSessionMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    robots: { follow: false, index: false },
    title: t({
      description: "The name of the app's home, where the learner's next lesson is. A verb.",
      id: "learnPage",
      message: "Learn",
    }),
  };
}

function SessionMain({ children }: { children: React.ReactNode }) {
  return <main className="bg-background flex min-h-dvh flex-col">{children}</main>;
}

async function leaveToToday() {
  redirect({ href: SESSION_EXIT_HREF, locale: await lang() });
  return null;
}

/** A link that names only the block finds its session in what the goal has next. */
function findNamedBlock({ next, search }: { next: GoalNext | null; search: Search }) {
  const blockId = readUuidParam(search[SESSION_BLOCK_PARAM]);

  const sessionId =
    readUuidParam(search[STUDY_SESSION_PARAM]) ??
    (next && blockId
      ? getNextStops(next).find((stop) => stop.blockId === blockId)?.sessionId
      : null);

  return blockId && sessionId ? { blockId, sessionId } : null;
}

async function loadLessonFacts({
  goalId,
  isGuest,
  search,
  stop,
}: {
  goalId: string;
  isGuest: boolean;
  search: Search;
  stop: GoalStop;
}) {
  const { lessonId } = stop;

  // Another stop's wait is its own writing, which Up next follows from the address.
  if (stop.kind !== "lesson" || !lessonId) {
    return { facts: { availability: null }, readyLessons: NO_READY_LESSONS };
  }

  const waiting = await getLessonWaitingState({ lessonId });
  const state = waiting.status === "ready" ? waiting.state : null;
  const shown = readSessionStopParam(search[SESSION_STOP_PARAM]) === stop.key;

  const asked = {
    limit: shown ? readLessonLimitParam({ isGuest, value: search[LESSON_LIMIT_PARAM] }) : null,
    request: shown ? readAskedLesson(search) : ({ status: "idle" } as const),
    saved: state,
  };

  const lesson = getNextStopLesson(asked);
  const notWritten = getNotWritten({ ...asked, lesson });
  const availability = stop.hold;
  const waits = lesson !== "ready" && !notWritten && !availability;

  return {
    facts: { availability, generationId: getAskedRunId(asked), lesson, notWritten },
    readyLessons: waits
      ? await readFirstLessonReadyLessons({ goalId, lessonId })
      : NO_READY_LESSONS,
  };
}

/** Up next on its own, or after the story of the task the address names. */
async function NextView({
  finished,
  goalId,
  isGuest,
  next,
  search,
}: {
  /** The finished task the address names: its story is read back before what's next. */
  finished: NamedBlock | null;
  goalId: string;
  isGuest: boolean;
  next: GoalNext;
  search: Search;
}) {
  const stopKey = readSessionStopParam(search[SESSION_STOP_PARAM]);

  const stop =
    findSetStop(next, (row) => row.key === stopKey && canStartStop(row)) ?? getUpNext(next);

  if (!stop) {
    return leaveToToday();
  }

  const [{ facts, readyLessons }, told, buddy] = await Promise.all([
    loadLessonFacts({ goalId, isGuest, search, stop }),
    finished
      ? getStudyTimeZone().then((timeZone) => getStudyBlockStory({ ...finished, timeZone }))
      : null,
    getLearnerBuddy(),
  ]);

  const { generation } = search;
  const wait = stop.key === stopKey ? readStopWaitParam(search[SESSION_WRITING_PARAM]) : null;

  return (
    <SessionMain>
      <LazyReadyLessons firstPage={readyLessons} key={goalId} origin={{ goalId }}>
        <LazySessionNext
          {...facts}
          {...(wait && { generationId: typeof generation === "string" ? generation : null })}
          buddy={buddy}
          goalId={goalId}
          key={`${goalId}:${stop.key}`}
          next={next}
          readback={told?.status === "ready" ? told.story : null}
          stop={stop}
          storyId={readSessionStopParam(search[SESSION_STORY_PARAM])}
          wait={wait}
        />
      </LazyReadyLessons>
    </SessionMain>
  );
}

async function BlockView({
  detail,
  goalId,
  next,
  sessionId,
}: {
  detail: StudyBlockDetail;
  goalId: string;
  next: GoalNext | null;
  sessionId: string;
}) {
  const { block } = detail;

  const stop = next
    ? (getNextStops(next).find(({ blockId }) => blockId === block.id) ?? null)
    : null;

  const [profile, tutor] = await Promise.all([getLearningProfile(), getQuestionTutorViewer()]);

  return (
    <SessionMain>
      <DrawnMath content={detail}>
        <SessionBlockClient
          detail={detail}
          leftHanded={profile?.leftHanded ?? false}
          offer={stop?.canSkip ? { goalId, stop } : null}
          sessionId={sessionId}
          stop={stop}
          tutor={tutor}
        />
      </DrawnMath>
    </SessionMain>
  );
}

const QUESTION_KINDS = new Set<StudyBlockDetail["block"]["kind"]>(["practice", "review"]);

function isPlayedHere({ block }: StudyBlockDetail): boolean {
  return block.status === "active" && QUESTION_KINDS.has(block.kind);
}

async function SessionContent({ searchParams }: Pick<Props, "searchParams">) {
  const [session, search, activeGoalId] = await Promise.all([
    getLearnerSession(),
    searchParams,
    getActiveGoalId(),
  ]);

  if (!session) {
    return <AuthGateScreen next={{ pathname: "/session", query: search }} />;
  }

  const goalId = readUuidParam(search[SESSION_GOAL_PARAM]) ?? activeGoalId;

  if (!goalId) {
    redirect({ href: "/start", locale: await lang() });
    return null;
  }

  const result = await getGoalNext({ goalId, timeZone: await getStudyTimeZone() });
  const next = result.status === "ready" ? result.next : null;
  const named = findNamedBlock({ next, search });
  const block = named ? await getStudyBlock(named) : null;

  if (named && block?.status === "ready" && isPlayedHere(block.detail)) {
    return (
      <BlockView detail={block.detail} goalId={goalId} next={next} sessionId={named.sessionId} />
    );
  }

  const storyId = readSessionStopParam(search[SESSION_STORY_PARAM]);

  if (!next || (next.status !== "study" && !getUpNext(next))) {
    return storyId ? (
      <SessionMain>
        <LazySessionNext buddy={await getLearnerBuddy()} goalId={goalId} storyId={storyId} />
      </SessionMain>
    ) : (
      leaveToToday()
    );
  }

  const finished = block?.status === "ready" && block.detail.block.status === "completed";

  return (
    <NextView
      finished={finished ? named : null}
      goalId={goalId}
      isGuest={session.user.isAnonymous ?? false}
      next={next}
      search={search}
    />
  );
}

/** What's next in the goal, or the questions of a stop that's under way. */
export function SessionPage({ searchParams }: Props) {
  return (
    <LearnerProvider>
      <Suspense
        fallback={
          <SessionMain>
            <SessionSkeleton />
          </SessionMain>
        }
      >
        <StoryHostView>
          <SessionContent searchParams={searchParams} />
        </StoryHostView>
      </Suspense>
    </LearnerProvider>
  );
}
