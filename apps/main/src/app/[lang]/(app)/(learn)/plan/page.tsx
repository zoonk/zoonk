import { setReadingScriptAction } from "@/lib/language/reading-script-action";
import { skipAlphabetAction } from "@/lib/language/skip-alphabet-action";
import { getLearnerBuddy } from "@/lib/learn/learner-buddy";
import { getReadAt } from "@/lib/learn/read-at";
import { getActiveGoalId } from "@zoonk/core/goals/get-active-goal-id";
import { getActiveGoalSettings } from "@zoonk/core/goals/get-active-goal-settings";
import { getOwnedGoal } from "@zoonk/core/learner/get-owned-goal";
import { listSituationWorlds } from "@zoonk/core/situations/list-situation-worlds";
import { getLanguageProgressView } from "@zoonk/core/view-models/language/get-language-progress-view";
import { getLanguageAlphabet } from "@zoonk/core/view-models/language/get-language-units-view";
import { getPlanCertificates } from "@zoonk/core/view-models/map/get-field-map-view";
import { isPlanRevealOwed } from "@zoonk/core/view-models/onboarding/onboarding-steps";
import { getPlanTabPathView } from "@zoonk/core/view-models/plan/get-plan-view";
import { getPathStanding } from "@zoonk/core/view-models/progress/get-progress-view";
import { getPathSyllabusView } from "@zoonk/core/view-models/syllabus/get-syllabus-view";
import { hasSubjectPages } from "@zoonk/core/view-models/syllabus/subject-pages";
import { type JourneyWorld } from "@zoonk/learn/journey/journey-screen";
import { getPlanTopics } from "@zoonk/learn/journey/preparation/study-counts";
import { toSyllabusSection } from "@zoonk/learn/syllabus/syllabus-section-view";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import {
  retryGoalRebuildAction,
  setGoalAudienceAction,
  setGoalContentCountryAction,
  setGoalCountryAction,
} from "../_components/goal-status-action";
import { continueNextLevelAction } from "./journey-actions";
import { JourneyClient, JourneyFocusClient } from "./journey-client";
import { JourneyWithoutPlan, getGoalStatus, getShownPlan } from "./journey-without-plan";
import { PlanNoGoal } from "./plan-no-goal";
import { PlanSkeleton } from "./plan-skeleton";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Plan") };
}

/** An exam's course can finish before its plan does, so its certificate is read before the end. */
async function loadCertificates({
  finished,
  goal,
}: {
  finished: boolean;
  goal: { id: string; kind: string };
}) {
  if (!finished && goal.kind !== "exam") {
    return null;
  }

  return getPlanCertificates(goal.id);
}

type ActiveGoal = Awaited<ReturnType<typeof getActiveGoalSettings>>;

function getGoalCountry(goal: ActiveGoal) {
  return goal?.targetLanguage && goal.regionChoices.length > 0
    ? {
        choices: goal.regionChoices,
        language: goal.targetLanguage,
        onSave: setGoalCountryAction.bind(null, goal.id),
        region: goal.targetRegion,
      }
    : null;
}

function getGoalReadingScript(goal: ActiveGoal) {
  return goal?.targetLanguage && goal.readingScript && goal.scriptChoices.length > 0
    ? {
        choices: goal.scriptChoices,
        language: goal.targetLanguage,
        onSave: setReadingScriptAction.bind(null, goal.targetLanguage),
        script: goal.readingScript,
      }
    : null;
}

function getGoalContentCountry(goal: ActiveGoal) {
  return goal?.contentCountry
    ? {
        ...goal.contentCountry,
        language: goal.language,
        onChange: setGoalContentCountryAction.bind(null, goal.id),
        suggested: goal.suggested,
      }
    : null;
}

function getGoalAudience(goal: ActiveGoal) {
  return goal?.audience
    ? { ...goal.audience, onChange: setGoalAudienceAction.bind(null, goal.id) }
    : null;
}

function getPlanGoal({
  activeGoal,
  goal,
  timeZone,
}: {
  timeZone: string | null;
  activeGoal: ActiveGoal;
  goal: { displayName: string; kind: "exam" | "explain" | "language" | "learn" };
}) {
  return {
    audience: getGoalAudience(activeGoal),
    contentCountry: getGoalContentCountry(activeGoal),
    country: getGoalCountry(activeGoal),
    displayName: goal.displayName,
    examplesCountry: activeGoal?.examplesCountry ?? null,
    kind: goal.kind,
    readingScript: getGoalReadingScript(activeGoal),
    rebuild: activeGoal
      ? { onRetry: retryGoalRebuildAction.bind(null, activeGoal.id), state: activeGoal.rebuild }
      : null,
    timeZone,
  };
}

/** The Plan's progress card and its sheet, which count the same lessons and topics as the Plan. */
function getPreparation({
  forExam,
  standing,
  syllabus,
}: {
  forExam: boolean;
  standing:
    | Extract<Awaited<ReturnType<typeof getPathStanding>>, { status: "ready" }>["standing"]
    | null;
  syllabus: Awaited<ReturnType<typeof getPathSyllabusView>> | null;
}) {
  if (!standing?.preparation) {
    return null;
  }

  const ready = syllabus?.status === "ready" ? syllabus.syllabus : null;

  return {
    forExam,
    kind: "preparation" as const,
    lessons: ready?.lessons ?? null,
    preparation: standing.preparation,
    stillNeeded: standing.stillNeeded,
    topics: ready ? getPlanTopics(ready) : null,
  };
}

async function loadPlanDetails() {
  const language = await getLanguageProgressView();

  if (language.status === "ready") {
    return { language: language.progress, standing: null, syllabus: null };
  }

  const [progress, syllabus] = await Promise.all([getPathStanding(), getPathSyllabusView()]);

  return {
    language: null,
    standing: progress.status === "ready" ? progress.standing : null,
    syllabus,
  };
}

type Props = PageProps<"/[lang]/plan">;

async function OtherGoalFocus({ searchParams }: Props) {
  const { focus, goal: goalId } = await searchParams;

  if (focus !== "choose" || typeof goalId !== "string" || !isUuid(goalId)) {
    return null;
  }

  const [activeGoalId, owned] = await Promise.all([getActiveGoalId(), getOwnedGoal(goalId)]);

  if (
    activeGoalId === goalId ||
    owned.status !== "ready" ||
    owned.goal.status === "archived" ||
    isPlanRevealOwed(owned.goal)
  ) {
    return null;
  }

  const result = await getPlanTabPathView({ goalId });

  if (result.status !== "ready" || !result.view.plan.ready) {
    return null;
  }

  const { goal, plan } = result.view;

  return <JourneyFocusClient goal={goal} key={goal.id} plan={{ ...plan, stages: [] }} />;
}

async function loadRunningWorlds(): Promise<JourneyWorld[]> {
  const goalId = await getActiveGoalId();
  const result = goalId ? await listSituationWorlds({ goalId }) : null;

  return (result?.status === "ready" ? result.worlds : []).flatMap((world) => {
    const [running] = world.pending;

    return running
      ? [{ href: `/worlds/${encodeURIComponent(world.worldId)}`, running, title: world.title }]
      : [];
  });
}

async function JourneyContent() {
  const goalRead = getActiveGoalSettings();

  const [
    readAt,
    result,
    { language, standing, syllabus },
    alphabet,
    buddy,
    activeGoal,
    owned,
    worlds,
  ] = await Promise.all([
    getReadAt(),
    getPlanTabPathView(),
    loadPlanDetails(),
    getLanguageAlphabet(),
    getLearnerBuddy(),
    goalRead,
    goalRead.then((goal) => (goal ? getOwnedGoal(goal.id) : null)),
    loadRunningWorlds(),
  ]);

  // A quick explanation has no plan, so the Plan offers to start a goal.
  if (
    result.status === "noGoal" ||
    result.status === "unauthorized" ||
    activeGoal?.kind === "explain"
  ) {
    return <PlanNoGoal />;
  }

  const shown = getShownPlan({ owned, result });

  if (!shown) {
    return activeGoal ? <JourneyWithoutPlan goal={activeGoal} /> : <PlanNoGoal />;
  }

  const { goal, plan } = shown;

  const goalStatus = getGoalStatus(activeGoal);
  const readySyllabus = syllabus?.status === "ready" ? syllabus.syllabus : null;

  const subjects =
    readySyllabus && hasSubjectPages({ goalKind: readySyllabus.goal.kind, syllabus: readySyllabus })
      ? toSyllabusSection(readySyllabus)
      : null;

  const outliningNext = plan.stages.some((stage) =>
    stage.chapters.some((chapter) => chapter.state === "current" && chapter.writing),
  );

  const certificates = await loadCertificates({ finished: plan.state === "finished", goal });

  return (
    <JourneyClient
      alphabet={
        alphabet && {
          link: {
            href: `/learn/${alphabet.lessonId}`,
            pending: alphabet.pending,
            title: alphabet.title,
          },
          onSkip: skipAlphabetAction.bind(null, goal.id),
        }
      }
      buddy={buddy}
      certificates={certificates}
      goal={getPlanGoal({ activeGoal, goal, timeZone: activeGoal?.timezone ?? null })}
      goalId={goal.id}
      goalStatus={goalStatus}
      key={goal.id}
      language={language}
      lessons={activeGoal?.id === goal.id && activeGoal.lessons}
      outliningNext={outliningNext}
      plan={plan}
      readAt={readAt}
      preparation={getPreparation({ forExam: goal.kind === "exam", standing, syllabus })}
      shareHref={`/plan-link/${plan.planId}`}
      startNextLevel={continueNextLevelAction.bind(null, goal.id)}
      syllabus={subjects}
      worlds={worlds}
    />
  );
}

export default function JourneyPage(props: Props) {
  return (
    <Suspense fallback={<PlanSkeleton />}>
      <JourneyContent />
      <Suspense fallback={null}>
        <OtherGoalFocus {...props} />
      </Suspense>
    </Suspense>
  );
}
