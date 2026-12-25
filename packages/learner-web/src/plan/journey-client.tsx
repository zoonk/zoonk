"use client";

import { type LanguageProgressView } from "@zoonk/core/view-models/language/language-view-contract";
import { type FieldMapView } from "@zoonk/core/view-models/map/map-contract";
import {
  type GoalStatusControl,
  JourneyFocus,
  JourneyScreen,
  type JourneyStanding,
  type PlanEnd,
} from "@zoonk/learn/journey/journey-screen";
import { type PlanTutor } from "@zoonk/learn/plan/plan-context";
import { TopicOutlineProvider } from "@zoonk/learn/topic-outline/topic-outline-actions";
import { useBrowserValue } from "@zoonk/ui/hooks/use-browser-value";
import { getCertificatePath } from "@zoonk/utils/certificate-links";
import { currentVisit } from "@zoonk/utils/page-visit";
import { claimCourseCertificateAction } from "../components/learn/certificate-actions";
import { recordCertificateClaimArrival } from "../components/learn/certificate-claim-arrival";
import { useLearnerSite } from "../components/learn/learner-site";
import { useRouter } from "../i18n/navigation";
import { getPlanFocusTestHref } from "../lib/focus-test/focus-test-href";
import { RebuildFollower } from "../lib/goals/rebuild-follower";
import { callHref } from "../lib/language/call-href";
import { useRefreshOnPlanChange } from "../lib/learn/use-refresh-on-plan-change";
import { useTutorPlanDecision } from "../lib/learn/use-tutor-plan-decision";
import { answerHere, openingHere } from "../lib/session/tap-answer";
import { useTopicOutlineActions } from "../lib/topic-outlines/use-topic-outline-actions";
import { type JourneyPlaces, getJourneyLinks } from "./journey-hrefs";
import { useGoalStatus } from "./use-goal-status";
import { usePlanActions } from "./use-plan-actions";

type JourneyScreenProps = React.ComponentProps<typeof JourneyScreen>;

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

function getLanguageStanding(language: LanguageProgressView | null): JourneyStanding | null {
  if (!language) {
    return null;
  }

  return {
    kind: "language",
    language,
    speakingHref: "/speaking",
    speakingMockHref: callHref({
      from: "plan",
      source: { goalId: language.goal.id, kind: "speakingMock" },
    }),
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
  const decide = useTutorPlanDecision(goalId);
  const languageStanding = getLanguageStanding(language);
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

  const { rebuild } = props.goal;
  const { places } = useLearnerSite();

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
      {rebuild?.state === "preparing" && (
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
          rebuild: rebuild && { ...rebuild, onRetry: retryThenRead(rebuild.onRetry) },
        }}
        goalStatus={status}
        links={getJourneyLinks({
          brands: places.brands ?? null,
          goalId,
          goalKind: props.goal.kind,
          lessons,
          mindMaps: places.mindMaps ?? null,
        })}
        openAdjust={arrival === "adjust"}
        openFocus={arrival === "choose"}
        refresh={refreshOnPlanChange}
        standing={languageStanding ?? preparation}
        tutor={{ buddy, decide, href: "/buddy" }}
      />
    </TopicOutlineProvider>
  );
}
