import { getActiveGoalId } from "@zoonk/core/goals/get-active-goal-id";
import { getActiveGoalSettings } from "@zoonk/core/goals/get-active-goal-settings";
import { getOwnedGoal } from "@zoonk/core/learner/get-owned-goal";
import { type GoalStages } from "@zoonk/core/plans/stage-contract";
import { type GoalStop } from "@zoonk/core/stops/goal-next-contract";
import { getLanguageProgressView } from "@zoonk/core/view-models/language/get-language-progress-view";
import { getLanguageAlphabet } from "@zoonk/core/view-models/language/get-language-units-view";
import { getGoalStages } from "@zoonk/core/view-models/learn/get-goal-stages";
import { getGoalWeek } from "@zoonk/core/view-models/learn/get-goal-week";
import { getPlanCertificates } from "@zoonk/core/view-models/map/get-field-map-view";
import { isPlanRevealOwed } from "@zoonk/core/view-models/onboarding/onboarding-steps";
import { getPlanTabPathView } from "@zoonk/core/view-models/plan/get-plan-view";
import {
  type PathPreparation,
  getPathPreparation,
} from "@zoonk/core/view-models/progress/get-progress-view";
import { getPathSyllabusView } from "@zoonk/core/view-models/syllabus/get-syllabus-view";
import { hasSubjectPages } from "@zoonk/core/view-models/syllabus/subject-pages";
import { type SyllabusView } from "@zoonk/core/view-models/syllabus/syllabus-contract";
import { listPlanChapters } from "@zoonk/learn/stages/plan-chapters";
import { toSentStageRow } from "@zoonk/learn/stages/stage-rows";
import { type StageFilter } from "@zoonk/learn/stages/stages-screen";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import {
  retryGoalRebuildAction,
  setGoalAudienceAction,
  setGoalContentCountryAction,
  setGoalCountryAction,
} from "../frame/goal-status-action";
import { type RouteProps } from "../i18n/route-props";
import { setReadingScriptAction } from "../lib/language/reading-script-action";
import { skipAlphabetAction } from "../lib/language/skip-alphabet-action";
import { getLearnerBuddy } from "../lib/learn/learner-buddy";
import { getReadAt } from "../lib/learn/read-at";
import { getStudyTimeZone } from "../lib/learner/learner-clock";
import { readNextStop } from "../lib/session/read-next-stop";
import { continueNextLevelAction } from "./plan-actions";
import { StagesClient, StagesFocusClient } from "./stages-client";
import { StagesNoGoal } from "./stages-no-goal";
import { StagesSkeleton } from "./stages-skeleton";
import { StagesWithoutPlan, getGoalStatus, getShownPlan } from "./stages-without-plan";

export async function getStagesMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Full plan") };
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

/** What the goal's number counts, for its sheet. */
function getLessonsStanding({
  next,
  preparation,
  syllabus,
}: {
  next: GoalStop | null;
  preparation: PathPreparation | null;
  syllabus: SyllabusView | null;
}) {
  return preparation
    ? { kind: "lessons" as const, lessons: syllabus?.lessons ?? null, next, preparation }
    : null;
}

async function loadPlanDetails() {
  const language = await getLanguageProgressView();

  if (language.status === "ready") {
    return { language: language.progress, next: null, preparation: null, syllabus: null };
  }

  const [progress, next, syllabus] = await Promise.all([
    getPathPreparation(),
    readNextStop(),
    getPathSyllabusView(),
  ]);

  return {
    language: null,
    next,
    preparation: progress.status === "ready" ? progress.preparation : null,
    syllabus: syllabus.status === "ready" ? syllabus.syllabus : null,
  };
}

/**
 * The subjects over the stages, each with how much of it is done, then the ones the plan leaves out:
 * their pages say why and bring them back.
 */
function listFilters({
  stages,
  syllabus,
}: {
  stages: GoalStages;
  syllabus: SyllabusView | null;
}): StageFilter[] {
  if (!syllabus || !hasSubjectPages({ goalKind: syllabus.goal.kind, syllabus })) {
    return [];
  }

  const findPage = (name: string) =>
    syllabus.subjects.find((subject) => subject.name === name || subject.shortName === name);

  const listed = stages.subjects.map(({ name, progress }) => {
    const page = findPage(name);
    return { hasPage: Boolean(page), key: page?.key ?? name, name, share: progress.value };
  });

  const leftOut = syllabus.subjects
    .filter(({ key }) => listed.every((filter) => filter.key !== key))
    .map(({ key, name, shortName }) => ({
      hasPage: true,
      key,
      name: shortName ?? name,
      share: null,
    }));

  return [...listed, ...leftOut];
}

type Props = RouteProps;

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

  return <StagesFocusClient goal={goal} key={goal.id} plan={{ ...plan, stages: [] }} />;
}

async function StagesContent({ searchParams }: Props) {
  const goalRead = getActiveGoalSettings();

  const [
    readAt,
    result,
    listed,
    { language, next, preparation, syllabus },
    alphabet,
    buddy,
    activeGoal,
    owned,
    week,
  ] = await Promise.all([
    getReadAt(),
    getPlanTabPathView(),
    goalRead.then((goal) => (goal ? getGoalStages({ goalId: goal.id }) : null)),
    loadPlanDetails(),
    getLanguageAlphabet(),
    getLearnerBuddy(),
    goalRead,
    goalRead.then((goal) => (goal ? getOwnedGoal(goal.id) : null)),
    Promise.all([goalRead, getStudyTimeZone()]).then(([goal, timeZone]) =>
      goal ? getGoalWeek({ goalId: goal.id, timeZone }) : null,
    ),
  ]);

  // A quick explanation has no stages, so the page offers to start a goal.
  if (
    result.status === "noGoal" ||
    result.status === "unauthorized" ||
    activeGoal?.kind === "explain"
  ) {
    return <StagesNoGoal />;
  }

  const shown = getShownPlan({ owned, result });

  if (!shown || !week || listed?.status !== "ready") {
    return activeGoal ? <StagesWithoutPlan goal={activeGoal} /> : <StagesNoGoal />;
  }

  const { goal, plan } = shown;

  const { stages } = listed;
  const { focus } = await searchParams;
  const filters = listFilters({ stages, syllabus });

  const outliningNext = plan.stages.some((stage) =>
    stage.chapters.some((chapter) => chapter.state === "current" && chapter.writing),
  );

  const certificates = await loadCertificates({ finished: plan.state === "finished", goal });

  return (
    <StagesClient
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
      // Subjects' pages list theirs, so with several only an arrival that picks a chapter needs them.
      chapters={filters.length > 1 && focus !== "chapters" ? null : listPlanChapters(plan.stages)}
      filters={filters}
      goal={getPlanGoal({ activeGoal, goal, timeZone: activeGoal?.timezone ?? null })}
      goalId={goal.id}
      goalStatus={getGoalStatus(activeGoal)}
      key={goal.id}
      language={language}
      lessons={getLessonsStanding({ next, preparation, syllabus })}
      outliningNext={outliningNext}
      // The stages come as rows of their own, so the plan's copy of them stays on the server.
      plan={{ ...plan, stages: [] }}
      readAt={readAt}
      shareHref={`/plan-link/${plan.planId}`}
      stages={{
        progress: stages.progress,
        rows: stages.stages.map((stage) => toSentStageRow(stage)),
      }}
      startNextLevel={continueNextLevelAction.bind(null, goal.id)}
      week={week}
    />
  );
}

export function StagesPage(props: Props) {
  return (
    <Suspense fallback={<StagesSkeleton />}>
      <StagesContent {...props} />
      <Suspense fallback={null}>
        <OtherGoalFocus {...props} />
      </Suspense>
    </Suspense>
  );
}
