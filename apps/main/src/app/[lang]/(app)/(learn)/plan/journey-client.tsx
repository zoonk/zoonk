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
import { getPlanFocusTestHref } from "@/lib/focus-test/focus-test-href";
import { getGoalBasesAdvice } from "@/lib/goals/goal-bases-advice";
import { readGoalGenerationId } from "@/lib/goals/read-goal-generation-id";
import { RebuildFollower } from "@/lib/goals/rebuild-follower";
import { useOpenLanguageConversation } from "@/lib/language/use-start-language-conversation";
import { useRefreshOnPlanChange } from "@/lib/learn/use-refresh-on-plan-change";
import { answerHere, openingHere, stayingHere } from "@/lib/session/tap-answer";
import { useTopicOutlineActions } from "@/lib/topic-outlines/use-topic-outline-actions";
import { useWorkflowRun } from "@/lib/workflow/use-workflow-run";
import { type LanguageProgressView } from "@zoonk/core/view-models/language/language-view-contract";
import { type FieldMapView } from "@zoonk/core/view-models/map/map-contract";
import { JourneyBuilding, JourneySetup } from "@zoonk/learn/journey/journey-planless";
import {
  type GoalStatusControl,
  JourneyFocus,
  type JourneyLinks,
  JourneyScreen,
  type JourneyStanding,
  type PlanActions,
  type PlanEnd,
  type PlanTutor,
} from "@zoonk/learn/journey/journey-screen";
import { TopicOutlineProvider } from "@zoonk/learn/topic-outline/topic-outline-actions";
import { useBrowserValue } from "@zoonk/ui/hooks/use-browser-value";
import { getCertificatePath } from "@zoonk/utils/certificate-links";
import { currentVisit } from "@zoonk/utils/page-visit";
import {
  changePlanAction,
  chooseExamOptionAction,
  choosePlanToolsAction,
  decidePlanAction,
  previewPlanChangeAction,
} from "./journey-actions";

function useGoalStatus({
  goalId,
  status,
}: {
  goalId: string;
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
    status,
  };
}

type PlanlessGoal = { goalId: string; goalStatus: GoalStatusControl["status"]; goalTitle: string };

export function JourneySetupClient({ goalId, goalStatus, goalTitle }: PlanlessGoal) {
  const status = useGoalStatus({ goalId, status: goalStatus });

  return (
    <JourneySetup continueHref={`/start/${goalId}`} goalStatus={status} goalTitle={goalTitle} />
  );
}

/** "Try again" starts the run only on the learner's tap. */
export function JourneyBuildingClient({ goalId, goalStatus, goalTitle }: PlanlessGoal) {
  const router = useRouter();
  const status = useGoalStatus({ goalId, status: goalStatus });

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

/**
 * The learner's places the Plan lists under "More" once each has something to show. Mind maps is
 * always listed: every learner can make maps of their own, whatever the goal.
 */
type JourneyPlaces = { lessons: boolean };

function getJourneyLinks({
  goalId,
  goalKind,
  lessons,
}: JourneyPlaces & { goalId: string; goalKind: JourneyScreenProps["goal"]["kind"] }): JourneyLinks {
  return {
    call: ({ blockId, sessionId }) => `/checkpoint/${blockId}?session=${sessionId}`,
    challenge: (planItemId) => `/challenge/${planItemId}`,
    chapter: (chapterId) =>
      goalKind === "language" ? `/content/units/${chapterId}` : `/content/chapters/${chapterId}`,
    course: getCourseHref,
    exam: goalKind === "exam" ? "/exam" : null,
    focusTest: getPlanFocusTestHref(goalId),
    lessons: lessons ? "/lessons" : null,
    levelTest: "/level-test",
    mindMaps: "/mind-maps",
    mocks: goalKind === "exam" ? "/mock/new" : null,
    placementTest: "/placement-test",
    subject: (key) => `/plan/${key}`,
  };
}

function useArrivalChoice(goalId: string): string | null {
  return useBrowserValue(
    () => {
      const search = new URLSearchParams(globalThis.location.search);
      const focus = search.get("focus");
      const goals = search.getAll("goal");

      if (focus === "choose" && goals.length > 0 && (goals.length !== 1 || goals[0] !== goalId)) {
        return null;
      }

      return focus;
    },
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
  certificates: FieldMapView["certificates"];
  goalId: string;
  goalStatus: GoalStatusControl["status"];
  language: LanguageProgressView | null;
  preparation: Extract<JourneyStanding, { kind: "preparation" }> | null;
  readAt: number;
  startNextLevel: () => Promise<boolean>;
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

function usePlanActions(goalId: string): PlanActions {
  const router = useRouter();

  return {
    adviseOnBases: () => getGoalBasesAdvice(goalId),
    change: changePlanAction.bind(null, goalId),
    chooseExamOption: chooseExamOptionAction.bind(null, goalId),
    chooseTools: async (input) => {
      const here = currentVisit();
      const chosen = await choosePlanToolsAction(goalId, input);

      if (chosen === true && here()) {
        router.refresh();
      }

      return chosen;
    },
    decide: decidePlanAction.bind(null, goalId),
    preview: previewPlanChangeAction.bind(null, goalId),
  };
}

export function JourneyFocusClient({
  goal,
  plan,
}: Pick<JourneyClientProps, "plan"> & {
  goal: Pick<JourneyScreenProps["goal"], "displayName" | "kind">;
}) {
  const goalId = plan.goalId;
  const actions = usePlanActions(goalId);

  return (
    <JourneyFocus
      actions={actions}
      goal={{ ...goal, timeZone: null }}
      plan={plan}
      focusTestHref={getPlanFocusTestHref(goalId)}
    />
  );
}

export function JourneyClient({
  buddy,
  certificates,
  goalId,
  goalStatus,
  language,
  lessons,
  preparation,
  readAt,
  startNextLevel,
  ...props
}: JourneyClientProps & { buddy: PlanTutor["buddy"] }) {
  const router = useRouter();
  const actions = usePlanActions(goalId);
  const refreshOnPlanChange = useRefreshOnPlanChange({ goalId, readAt, watch: "plan" });
  const languageStanding = useLanguageStanding(language);
  const status = useGoalStatus({ goalId, status: goalStatus });
  const arrival = useArrivalChoice(goalId);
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

  const openNextLevel = async () => {
    const here = currentVisit();
    const started = await startNextLevel();

    if (started && here()) {
      router.refresh();
    }

    return started;
  };

  const { audience, contentCountry } = props.goal;

  const retryThenRead = (onRetry: () => Promise<boolean>) => async () => {
    const here = currentVisit();
    const started = await onRetry();

    if (started && here()) {
      router.refresh();
    }

    return started;
  };

  return (
    <TopicOutlineProvider value={outlineActions}>
      {(contentCountry ?? audience)?.rebuild === "preparing" && (
        <RebuildFollower goalId={goalId} onSettled={() => router.refresh()} />
      )}

      <JourneyScreen
        {...props}
        actions={actions}
        end={{
          certificates: certificates && {
            onClaim: claimCertificates,
            unclaimed: certificates.unclaimed,
            view: getCertificatesView(certificates.earned),
          },
          startNextLevel: openNextLevel,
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
        links={getJourneyLinks({ goalId, goalKind: props.goal.kind, lessons })}
        openAdjust={arrival === "adjust"}
        openFocus={arrival === "choose"}
        refresh={refreshOnPlanChange}
        standing={languageStanding ?? preparation}
        tutor={{ buddy, href: "/buddy" }}
      />
    </TopicOutlineProvider>
  );
}
