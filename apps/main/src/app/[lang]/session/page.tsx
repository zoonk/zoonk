import { getActiveGoalId } from "@zoonk/core/goals/get-active-goal-id";
import { getLessonWaitingState } from "@zoonk/core/lookahead/get-lesson-waiting-state";
import { getStudyBlock } from "@zoonk/core/sessions/get-study-block";
import { getStudyBlockStory } from "@zoonk/core/sessions/get-study-block-story";
import { getGoalNext } from "@zoonk/core/stops/get-goal-next";
import { type GoalNext, type GoalStop } from "@zoonk/core/stops/goal-next-contract";
import { getSession } from "@zoonk/core/users/get-session";
import { readMindMapPlace } from "@zoonk/learn/mind-maps/_utils/mind-map-urls";
import { DrawnMath } from "@zoonk/learn/rich-text/drawn-math";
import { type StudyBlockDetail } from "@zoonk/learn/session/session-types";
import { canStartStop, findSetStop, getNextStops, getUpNext } from "@zoonk/learn/session/set-stops";
import { AuthGateScreen } from "@zoonk/learner-web/components/auth-gate";
import { MainLearnProvider } from "@zoonk/learner-web/components/learn/main-learn-provider";
import { ReadyLessons } from "@zoonk/learner-web/components/learn/ready-lessons";
import { StoryHostView } from "@zoonk/learner-web/components/session/story-host-view";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { getLearnerBuddy } from "@zoonk/learner-web/lib/learn/learner-buddy";
import { getQuestionTutorViewer } from "@zoonk/learner-web/lib/learn/tutor-viewer";
import { getStudyTimeZone } from "@zoonk/learner-web/lib/learner/learner-clock";
import { STUDY_SESSION_PARAM } from "@zoonk/learner-web/lib/lessons/lesson-player-params";
import { readLessonWritingRequest } from "@zoonk/learner-web/lib/lessons/lesson-writing-href";
import {
  NO_READY_LESSONS,
  readFirstLessonReadyLessons,
} from "@zoonk/learner-web/lib/ready-lessons/read-ready-lessons";
import {
  LESSON_LIMIT_PARAM,
  readLessonLimitParam,
} from "@zoonk/learner-web/lib/session/lesson-limit-param";
import {
  SESSION_BLOCK_PARAM,
  readSessionBlockParam,
} from "@zoonk/learner-web/lib/session/session-block-param";
import {
  SESSION_GOAL_PARAM,
  readSessionGoalParam,
} from "@zoonk/learner-web/lib/session/session-goal-param";
import {
  SESSION_STOP_PARAM,
  SESSION_STORY_PARAM,
  SESSION_WRITING_PARAM,
  readSessionStopParam,
  readStopWaitParam,
} from "@zoonk/learner-web/lib/session/session-stop-param";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { lang } from "next/root-params";
import { Suspense } from "react";
import { getAskedRunId, getNextStopLesson, getNotWritten } from "./next-stop-lesson";
import { SessionBlockClient, SessionNextClient } from "./session-client";
import { SESSION_EXIT_HREF } from "./session-exit";
import { MapReviewView } from "./session-map-review";
import { SessionSkeleton } from "./session-skeleton";

type Props = PageProps<"/[lang]/session">;

type Search = Awaited<Props["searchParams"]>;

type NamedBlock = { blockId: string; sessionId: string };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { robots: { follow: false, index: false }, title: t("Today") };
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
  const blockId = readSessionBlockParam(search[SESSION_BLOCK_PARAM]);

  const sessionId =
    readSessionBlockParam(search[STUDY_SESSION_PARAM]) ??
    (next && blockId
      ? getNextStops(next).find((stop) => stop.blockId === blockId)?.sessionId
      : null);

  return blockId && sessionId ? { blockId, sessionId } : null;
}

async function loadLessonFacts({
  goalId,
  search,
  stop,
}: {
  goalId: string;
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
    limit: shown ? readLessonLimitParam(search[LESSON_LIMIT_PARAM]) : null,
    request: shown ? readLessonWritingRequest(search) : ({ status: "idle" } as const),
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
  next,
  search,
}: {
  /** The finished task the address names: its story is read back before what's next. */
  finished: NamedBlock | null;
  goalId: string;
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
    loadLessonFacts({ goalId, search, stop }),
    finished
      ? getStudyTimeZone().then((timeZone) => getStudyBlockStory({ ...finished, timeZone }))
      : null,
    getLearnerBuddy(),
  ]);

  const { generation } = search;
  const wait = stop.key === stopKey ? readStopWaitParam(search[SESSION_WRITING_PARAM]) : null;

  return (
    <SessionMain>
      <ReadyLessons firstPage={readyLessons} origin={{ goalId }}>
        <SessionNextClient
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
      </ReadyLessons>
    </SessionMain>
  );
}

async function BlockView({
  detail,
  goalId,
  next,
  search,
  sessionId,
}: {
  detail: StudyBlockDetail;
  goalId: string;
  next: GoalNext | null;
  search: Search;
  sessionId: string;
}) {
  const { block } = detail;

  if (block.maps) {
    return (
      <SessionMain>
        <MapReviewView
          block={block}
          goalId={goalId}
          place={readMindMapPlace(search)}
          sessionId={sessionId}
        />
      </SessionMain>
    );
  }

  const stop = next
    ? (getNextStops(next).find(({ blockId }) => blockId === block.id) ?? null)
    : null;

  return (
    <SessionMain>
      <DrawnMath content={detail}>
        <SessionBlockClient
          detail={detail}
          offer={stop?.canSkip ? { goalId, stop } : null}
          sessionId={sessionId}
          stop={stop}
          tutor={await getQuestionTutorViewer()}
        />
      </DrawnMath>
    </SessionMain>
  );
}

const QUESTION_KINDS = new Set<StudyBlockDetail["block"]["kind"]>(["practice", "review"]);

function isPlayedHere({ block }: StudyBlockDetail): boolean {
  return (
    (block.status === "active" && QUESTION_KINDS.has(block.kind)) ||
    (block.maps !== null && block.status === "completed")
  );
}

async function SessionContent({ searchParams }: Pick<Props, "searchParams">) {
  const [session, search, activeGoalId] = await Promise.all([
    getSession(),
    searchParams,
    getActiveGoalId(),
  ]);

  if (!session) {
    return <AuthGateScreen next={{ pathname: "/session", query: search }} />;
  }

  const goalId = readSessionGoalParam(search[SESSION_GOAL_PARAM]) ?? activeGoalId;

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
      <BlockView
        detail={block.detail}
        goalId={goalId}
        next={next}
        search={search}
        sessionId={named.sessionId}
      />
    );
  }

  const storyId = readSessionStopParam(search[SESSION_STORY_PARAM]);

  if (!next || (next.status !== "study" && !getUpNext(next))) {
    return storyId ? (
      <SessionMain>
        <SessionNextClient buddy={await getLearnerBuddy()} goalId={goalId} storyId={storyId} />
      </SessionMain>
    ) : (
      leaveToToday()
    );
  }

  const finished = block?.status === "ready" && block.detail.block.status === "completed";

  return (
    <NextView finished={finished ? named : null} goalId={goalId} next={next} search={search} />
  );
}

/** What's next in the goal, or the questions of a stop that's under way. */
export default function SessionPage({ searchParams }: Props) {
  return (
    <MainLearnProvider>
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
    </MainLearnProvider>
  );
}
