import { getPathname } from "@/i18n/navigation";
import { setReadingScriptAction } from "@/lib/language/reading-script-action";
import { skipAlphabetAction } from "@/lib/language/skip-alphabet-action";
import { hasLessons } from "@/lib/learn/has-lessons";
import { getLearnerBuddy } from "@/lib/learn/learner-buddy";
import { getReadAt } from "@/lib/learn/read-at";
import { getGoalsCacheTag, getLearningProfileCacheTag } from "@zoonk/core/cache/tags";
import { listCurrentUserGoalPaths } from "@zoonk/core/goals/list-current-user-goals";
import { getSession } from "@zoonk/core/users/get-session";
import { getLanguageProgressView } from "@zoonk/core/view-models/language/get-language-progress-view";
import { getLanguageAlphabet } from "@zoonk/core/view-models/language/get-language-units-view";
import { getPlanCertificates } from "@zoonk/core/view-models/map/get-field-map-view";
import { getPathOnboarding } from "@zoonk/core/view-models/onboarding/get-onboarding";
import { hasOnboardingQuestions } from "@zoonk/core/view-models/onboarding/onboarding-steps";
import { getPlanTabPathView } from "@zoonk/core/view-models/plan/get-plan-view";
import { getPathStanding } from "@zoonk/core/view-models/progress/get-progress-view";
import { getPathSyllabusView } from "@zoonk/core/view-models/syllabus/get-syllabus-view";
import { hasSubjectPages } from "@zoonk/core/view-models/syllabus/subject-pages";
import { getPlanTopics } from "@zoonk/learn/journey/preparation/study-counts";
import { toSyllabusSection } from "@zoonk/learn/syllabus/syllabus-section-view";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { isUuid } from "@zoonk/utils/uuid";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { cacheTag } from "next/cache";
import { lang } from "next/root-params";
import { Suspense } from "react";
import {
  retryGoalRebuildAction,
  setGoalAudienceAction,
  setGoalContentCountryAction,
  setGoalCountryAction,
} from "../_components/goal-status-action";
import { continueNextLevelAction } from "./journey-actions";
import {
  JourneyBuildingClient,
  JourneyClient,
  JourneyFocusClient,
  JourneySetupClient,
} from "./journey-client";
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

function getGoalStatus(goal: { status: string } | null) {
  return goal?.status === "paused" || goal?.status === "completed" ? goal.status : "active";
}

function findActiveGoal(list: Awaited<ReturnType<typeof listCurrentUserGoalPaths>>) {
  return list?.goals.find((candidate) => candidate.id === list.activeGoalId) ?? null;
}

function getGoalCountry(goal: ReturnType<typeof findActiveGoal>) {
  return goal?.targetLanguage && goal.regionChoices.length > 0
    ? {
        choices: goal.regionChoices,
        language: goal.targetLanguage,
        onSave: setGoalCountryAction.bind(null, goal.id),
        region: goal.targetRegion,
      }
    : null;
}

function getGoalReadingScript(goal: ReturnType<typeof findActiveGoal>) {
  return goal?.targetLanguage && goal.readingScript && goal.scriptChoices.length > 0
    ? {
        choices: goal.scriptChoices,
        language: goal.targetLanguage,
        onSave: setReadingScriptAction.bind(null, goal.targetLanguage),
        script: goal.readingScript,
      }
    : null;
}

function getGoalContentCountry(goal: ReturnType<typeof findActiveGoal>) {
  return goal?.contentCountry
    ? {
        ...goal.contentCountry,
        language: goal.language,
        onChange: setGoalContentCountryAction.bind(null, goal.id),
        onRetry: retryGoalRebuildAction.bind(null, goal.id),
        suggested: goal.suggested,
      }
    : null;
}

function getGoalAudience(goal: ReturnType<typeof findActiveGoal>) {
  return goal?.audience
    ? {
        ...goal.audience,
        onChange: setGoalAudienceAction.bind(null, goal.id),
        onRetry: retryGoalRebuildAction.bind(null, goal.id),
      }
    : null;
}

function getPlanGoal({
  activeGoal,
  goal,
}: {
  activeGoal: ReturnType<typeof findActiveGoal>;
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
    timeZone: activeGoal?.timezone ?? null,
  };
}

/** Kept with the page's prefetch, so the tab opens on the right screen; goal and profile writes expire it. */
async function loadPlanlessStage(goalId: string): Promise<"building" | "setup" | null> {
  "use cache: private";

  const session = await getSession();

  if (!session) {
    return null;
  }

  cacheTag(getGoalsCacheTag(session.user.id), getLearningProfileCacheTag(session.user.id));

  const onboarding = await getPathOnboarding({ goalId });
  const steps = onboarding.status === "ready" ? onboarding.onboarding.steps : [];

  return hasOnboardingQuestions(steps) ? "setup" : "building";
}

async function JourneyWithoutPlan({
  goal,
}: {
  goal: { displayName: string; id: string; status: string };
}) {
  const stage = await loadPlanlessStage(goal.id);

  if (!stage) {
    return <PlanNoGoal />;
  }

  const Planless = stage === "setup" ? JourneySetupClient : JourneyBuildingClient;

  return (
    <Planless goalId={goal.id} goalStatus={getGoalStatus(goal)} goalTitle={goal.displayName} />
  );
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

  const goals = await listCurrentUserGoalPaths();

  if (!goals?.goals.some((goal) => goal.id === goalId && !goal.isActive)) {
    return null;
  }

  const result = await getPlanTabPathView({ goalId });

  if (result.status !== "ready" || !result.view.plan.ready) {
    return null;
  }

  const { goal, plan } = result.view;

  return <JourneyFocusClient goal={goal} key={goal.id} plan={{ ...plan, phases: [] }} />;
}

async function JourneyContent() {
  // The locale comes from the root param: a prefetch warms its caches with `params` still pending.
  const [readAt, result, { language, standing, syllabus }, alphabet, buddy, locale, goals] =
    await Promise.all([
      getReadAt(),
      getPlanTabPathView(),
      loadPlanDetails(),
      getLanguageAlphabet(),
      getLearnerBuddy(),
      lang(),
      listCurrentUserGoalPaths(),
    ]);

  const activeGoal = findActiveGoal(goals);

  // A quick explanation has no plan, so the Plan offers to start a goal.
  if (
    result.status === "noGoal" ||
    result.status === "unauthorized" ||
    activeGoal?.kind === "explain"
  ) {
    return <PlanNoGoal />;
  }

  if (result.status !== "ready" || !result.view.plan.ready) {
    return activeGoal ? <JourneyWithoutPlan goal={activeGoal} /> : <PlanNoGoal />;
  }

  const { goal, plan } = result.view;

  const goalStatus = getGoalStatus(activeGoal);
  const readySyllabus = syllabus?.status === "ready" ? syllabus.syllabus : null;

  const subjects =
    readySyllabus && hasSubjectPages({ goalKind: readySyllabus.goal.kind, syllabus: readySyllabus })
      ? toSyllabusSection(readySyllabus)
      : null;

  const outliningNext = plan.phases.some((phase) =>
    phase.chapters.some((chapter) => chapter.state === "current" && chapter.writing),
  );

  const [certificates, lessons] = await Promise.all([
    loadCertificates({ finished: plan.state === "finished", goal }),
    hasLessons(goal.id),
  ]);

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
      goal={getPlanGoal({ activeGoal, goal })}
      goalId={goal.id}
      goalStatus={goalStatus}
      language={language}
      lessons={lessons}
      outliningNext={outliningNext}
      plan={
        subjects
          ? { ...plan, phases: plan.phases.map((phase) => ({ ...phase, chapters: [] })) }
          : plan
      }
      readAt={readAt}
      preparation={getPreparation({ forExam: goal.kind === "exam", standing, syllabus })}
      shareHref={getPathname({
        href: `/plan-link/${plan.planId}`,
        locale: getSupportedLocaleFromLanguage(locale),
      })}
      startNextLevel={continueNextLevelAction.bind(null, goal.id)}
      syllabus={subjects}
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
