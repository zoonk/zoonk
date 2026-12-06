"use client";

import {
  renameGoalAction,
  setGoalStatusAction,
} from "@/app/[lang]/(app)/(learn)/_components/goal-status-action";
import { retryGenerationAction } from "@/app/[lang]/(app)/(onboarding)/start/onboarding-actions";
import { claimCourseCertificateAction } from "@/components/learn/certificate-actions";
import { recordCertificateClaimArrival } from "@/components/learn/certificate-claim-arrival";
import { getCourseHref } from "@/data/courses/course-href";
import { useRouter } from "@/i18n/navigation";
import { getGoalBasesAdvice } from "@/lib/goals/goal-bases-advice";
import { findGoalTimeToCover } from "@/lib/goals/goal-time-advice";
import { readGoalGenerationId } from "@/lib/goals/read-goal-generation-id";
import { readGoalRebuild } from "@/lib/goals/read-goal-rebuild";
import { useOpenLanguageConversation } from "@/lib/language/use-start-language-conversation";
import { useRefreshOnPlanChange } from "@/lib/learn/use-refresh-on-plan-change";
import { answerHere, openingHere, stayingHere } from "@/lib/session/tap-answer";
import { useTopicOutlineActions } from "@/lib/topic-outlines/use-topic-outline-actions";
import { useWorkflowRun } from "@/lib/workflow/use-workflow-run";
import { type LanguageProgressView } from "@zoonk/core/view-models/language/language-view-contract";
import { type FieldMapView } from "@zoonk/core/view-models/map/map-contract";
import { usePoll } from "@zoonk/learn/_utils/use-poll";
import { JourneyBuilding, JourneySetup } from "@zoonk/learn/journey/journey-planless";
import {
  type GoalStatusControl,
  type JourneyLinks,
  JourneyScreen,
  type JourneyStanding,
  type PlanActions,
  type PlanEnd,
  type PlanTutor,
  type StudyNext,
} from "@zoonk/learn/journey/journey-screen";
import { TopicOutlineProvider } from "@zoonk/learn/topic-outline/topic-outline-actions";
import { useBrowserValue } from "@zoonk/ui/hooks/use-browser-value";
import { getCertificatePath } from "@zoonk/utils/certificate-links";

function useGoalStatus({
  goalId,
  resume,
  status,
}: {
  goalId: string;
  resume: GoalStatusControl["resume"];
  status: GoalStatusControl["status"];
}): GoalStatusControl {
  const router = useRouter();

  return {
    onRename: (displayName) => renameGoalAction(goalId, displayName),
    onSetStatus: async (next) => {
      const here = next === "archived" ? openingHere() : stayingHere();
      const answered = await answerHere(setGoalStatusAction(goalId, next), here);

      if (typeof answered === "string") {
        return answered === "left" ? null : "failed";
      }

      const outcome = answered.answer;

      if (outcome === "saved" && next === "archived") {
        router.push("/today");
      } else if (outcome === "saved") {
        router.refresh();
      }

      return outcome;
    },
    resume,
    status,
  };
}

type PlanlessGoal = { goalId: string; goalStatus: GoalStatusControl["status"]; goalTitle: string };

export function JourneySetupClient({ goalId, goalStatus, goalTitle }: PlanlessGoal) {
  const status = useGoalStatus({ goalId, resume: false, status: goalStatus });

  return (
    <JourneySetup continueHref={`/start/${goalId}`} goalStatus={status} goalTitle={goalTitle} />
  );
}

const REBUILD_POLL_MS = 10_000;

/**
 * A new country's plan is prepared in the background. The goal's run ID can still be the previous
 * run's until the rebuild starts, so the Plan follows the rebuild itself and reads itself again once
 * it's saved or failed.
 */
function PlanRebuildFollower({ goalId }: { goalId: string }) {
  const router = useRouter();

  usePoll({
    active: true,
    intervalMs: REBUILD_POLL_MS,
    // A read that keeps failing (the goal gone, the API down) stops after usePoll's few errors.
    onPoll: async (signal) => {
      const rebuild = await readGoalRebuild(goalId);

      if (rebuild !== "preparing" && !signal.aborted) {
        router.refresh();
      }
    },
    startNow: false,
    timeoutMs: Number.POSITIVE_INFINITY,
  });

  return null;
}

/** "Try again" starts the run only on the learner's tap. */
export function JourneyBuildingClient({ goalId, goalStatus, goalTitle }: PlanlessGoal) {
  const router = useRouter();
  const status = useGoalStatus({ goalId, resume: false, status: goalStatus });

  const run = useWorkflowRun({
    generationId: null,
    kind: "curriculum",
    onReady: () => router.refresh(),
    readGenerationId: () => readGoalGenerationId(goalId),
    restart: () => retryGenerationAction(goalId),
  });

  return (
    <JourneyBuilding
      goalStatus={status}
      goalTitle={goalTitle}
      onRefresh={() => router.refresh()}
      run={run}
    />
  );
}

type JourneyScreenProps = React.ComponentProps<typeof JourneyScreen>;

/** The learner's places the Plan lists under "More" once each has something to show. */
type JourneyPlaces = { completedLessons: boolean; hasMindMaps: boolean; savedLessons: boolean };

function getJourneyLinks(
  goalKind: JourneyScreenProps["goal"]["kind"],
  { completedLessons, hasMindMaps, savedLessons }: JourneyPlaces,
): JourneyLinks {
  return {
    challenge: (planItemId) => `/challenge/${planItemId}`,
    chapter: (chapterId) =>
      goalKind === "language" ? `/content/units/${chapterId}` : `/content/chapters/${chapterId}`,
    completedLessons: completedLessons ? "/completed-lessons" : null,
    course: getCourseHref,
    exam: goalKind === "exam" ? "/exam" : null,
    focusTest: "/focus-test",
    levelTest: "/level-test",
    logbook: "/logbook",
    mindMaps: hasMindMaps ? "/mind-maps" : null,
    mocks: goalKind === "exam" ? "/mock/new" : null,
    placementTest: "/placement-test",
    savedLessons: savedLessons ? "/saved-lessons" : null,
    subject: (key) => `/plan/${key}`,
  };
}

const FOCUS_PARAM = "focus";
const CHOOSE_FOCUS = "choose";
const STUDY_EVERYTHING = "everything";
const ADJUST_PLAN = "adjust";
const ADJUST_SECTIONS = ["days", "time"] as const;

/** `?focus=adjust` opens the Adjust sheet; `?focus=time` and `?focus=days` open it at that control. */
function getAdjustArrival(arrival: string | null): boolean | (typeof ADJUST_SECTIONS)[number] {
  return ADJUST_SECTIONS.find((section) => section === arrival) ?? arrival === ADJUST_PLAN;
}

function useArrivalChoice(): string | null {
  return useBrowserValue(
    () => new URLSearchParams(globalThis.location.search).get(FOCUS_PARAM),
    () => null,
  );
}

function useLanguageStanding(language: LanguageProgressView | null): JourneyStanding | null {
  const openConversation = useOpenLanguageConversation();

  if (!language) {
    return null;
  }

  return {
    kind: "language",
    language,
    speakingHref: "/speaking",
    startSpeakingMock: () => openConversation({ goalId: language.goal.id, kind: "speakingMock" }),
  };
}

type JourneyClientProps = Omit<
  JourneyScreenProps,
  "actions" | "end" | "goalStatus" | "links" | "refresh" | "standing" | "tutor"
> & {
  actions: Omit<PlanActions, "adviseOnBases" | "findTimeToCover" | "readPlanAgain">;
  certificates: FieldMapView["certificates"];
  goalId: string;
  goalStatus: GoalStatusControl["status"];
  language: LanguageProgressView | null;
  next: StudyNext | null;
  preparation: Extract<JourneyStanding, { kind: "preparation" }> | null;
  readAt: number;
  resume: GoalStatusControl["resume"];
} & JourneyPlaces;

/** One opens its page; several open Certificates, marked for Plus while any is locked. */
function getCertificatesView(
  earned: NonNullable<FieldMapView["certificates"]>["earned"],
): NonNullable<PlanEnd["certificates"]>["view"] {
  const [first] = earned;

  if (!first) {
    return null;
  }

  return {
    href: earned.length > 1 ? "/certificates" : getCertificatePath(first.code),
    locked: earned.some((certificate) => certificate.locked),
    several: earned.length > 1,
  };
}

export function JourneyClient({
  actions,
  buddy,
  certificates,
  completedLessons,
  goalId,
  goalStatus,
  hasMindMaps,
  language,
  next,
  preparation,
  readAt,
  resume,
  savedLessons,
  ...props
}: JourneyClientProps & { buddy: PlanTutor["buddy"] }) {
  const router = useRouter();
  const refreshOnPlanChange = useRefreshOnPlanChange({ goalId, readAt, watch: "plan" });
  const languageStanding = useLanguageStanding(language);
  const status = useGoalStatus({ goalId, resume, status: goalStatus });
  const arrival = useArrivalChoice();
  const outlineActions = useTopicOutlineActions(goalId);

  const claimCertificates = async () => {
    const here = openingHere();
    const result = await answerHere(claimCourseCertificateAction(goalId), here);

    if (result === "left") {
      return true;
    }

    if (result === "failed" || !result.answer) {
      return false;
    }

    const unshown = result.answer.filter((facts) => facts.shownAt === null);
    const [first] = unshown;

    if (!first) {
      router.refresh();
      return true;
    }

    const destination = unshown.length > 1 ? "/certificates" : getCertificatePath(first.code);
    router.push(destination);

    recordCertificateClaimArrival(
      destination,
      unshown.map((facts) => facts.code),
    );

    return true;
  };

  const continueNextLevel = async (onContinue: () => Promise<boolean>) => {
    const started = await onContinue();

    if (started) {
      router.refresh();
    }

    return started;
  };

  const { audience, contentCountry } = props.goal;

  const retryThenRead = (onRetry: () => Promise<boolean>) => async () => {
    const started = await onRetry();

    if (started) {
      router.refresh();
    }

    return started;
  };

  return (
    <TopicOutlineProvider value={outlineActions}>
      {(contentCountry ?? audience)?.rebuild === "preparing" && (
        <PlanRebuildFollower goalId={goalId} />
      )}

      <JourneyScreen
        {...props}
        actions={{
          ...actions,
          adviseOnBases: () => getGoalBasesAdvice(goalId),
          chooseTools: async (input) => {
            const chosen = await actions.chooseTools(input);

            if (chosen === true) {
              router.refresh();
            }

            return chosen;
          },
          findTimeToCover: () => findGoalTimeToCover({ goalId }),
          readPlanAgain: () => router.refresh(),
        }}
        end={{
          certificates: certificates && {
            onClaim: claimCertificates,
            unclaimed: certificates.unclaimed,
            view: getCertificatesView(certificates.earned),
          },
          next: next && { ...next, onContinue: () => continueNextLevel(next.onContinue) },
        }}
        goal={{
          ...props.goal,
          audience: audience && { ...audience, onRetry: retryThenRead(audience.onRetry) },
          contentCountry: contentCountry && {
            ...contentCountry,
            onRetry: retryThenRead(contentCountry.onRetry),
          },
        }}
        goalStatus={status}
        links={getJourneyLinks(props.goal.kind, { completedLessons, hasMindMaps, savedLessons })}
        openAdjust={getAdjustArrival(arrival)}
        openFocus={arrival === CHOOSE_FOCUS}
        openFullCourse={arrival === STUDY_EVERYTHING}
        refresh={refreshOnPlanChange}
        standing={languageStanding ?? preparation}
        tutor={{ buddy, href: "/buddy" }}
      />
    </TopicOutlineProvider>
  );
}
