import { type GoalView } from "@repo/packages/core/src/goals/goal-contract.ts";
import { COURSE_QUESTION_LIMIT } from "@repo/packages/core/src/learner/placement/course-search.ts";
import { type OnboardingStep } from "@repo/packages/core/src/view-models/onboarding/onboarding-contract.ts";
// Onboarding screens after the goal box: understood card, placement question, plan reveal.
import { toOnboardingGuide } from "@repo/packages/core/src/view-models/onboarding/onboarding-guide-contract.ts";
import { StepDots } from "@repo/packages/learn/src/_components/step-dots.tsx";
import { getSetupProgress } from "@repo/packages/learn/src/onboarding/_utils/setup-progress.ts";
import { type RevealedPlan } from "@repo/packages/learn/src/onboarding/onboarding-actions.ts";
import { BAR_MIDDLE_CLASS } from "@repo/packages/learn/src/onboarding/onboarding-bar.tsx";
import { OnboardingFrame } from "@repo/packages/learn/src/onboarding/onboarding-frame.tsx";
import { OnboardingRailProvider } from "@repo/packages/learn/src/onboarding/onboarding-rail.tsx";
import { PlanReceipt } from "@repo/packages/learn/src/onboarding/plan-receipt.tsx";
import { StepsBarEnd } from "@repo/packages/learn/src/onboarding/start-over-menu.tsx";
import { PlacementQuestionScreen } from "@repo/packages/learn/src/onboarding/steps/placement-question.tsx";
import { PlanReveal } from "@repo/packages/learn/src/onboarding/steps/plan-reveal.tsx";
import { UnderstoodScreen } from "@repo/packages/learn/src/onboarding/understood/understood-screen.tsx";
import { type ReactNode, useEffect } from "react";
import { OnboardingShell, S, noop, type ViewProps } from "./common";
import { firstMissions } from "./first-missions";
import { careerPlan } from "./plan";
import { firstBlock } from "./today";

export const CAREER_ID = "goal-career";

/** The career goal as the server holds it once the "understood" card was confirmed. */
export function careerGoal(lang: "en" | "pt", extra: Partial<GoalView> = {}): GoalView {
  const c = S(lang).career;

  return {
    audience: null,
    contentCountry: null,
    countryDependent: false,
    createdAt: "2026-11-03T15:00:00.000Z",
    details: {
      answered: ["purpose", "role", "level"],
      purpose: "careerChange",
      targetPosition: c.title,
    },
    displayName: c.title,
    examBlueprintId: null,
    examCountry: null,
    examplesCountry: null,
    id: CAREER_ID,
    isActive: true,
    kind: "learn",
    language: lang === "pt" ? "pt" : "en",
    languageCountry: null,
    languageFlag: null,
    plan: null,
    primaryCourseId: null,
    prompt: c.goalText,
    readingScript: null,
    rebuild: "none",
    regionChoices: [],
    scriptChoices: [],
    status: "active",
    examDate: null,
    suggested: [],
    targetLanguage: null,
    targetRegion: null,
    timezone: "America/Sao_Paulo",
    title: c.title,
    ...extra,
  };
}

/** StepsFlow's bar for a question screen: Back, the step dots, and the "⋯" start-over menu. */
function StepsBar({
  children,
  current,
  goal,
  history,
  steps,
}: {
  children: ReactNode;
  current: OnboardingStep;
  goal: GoalView;
  history: OnboardingStep[];
  steps: OnboardingStep[];
}) {
  const progress = getSetupProgress({ current, history, view: { steps } });

  return (
    <OnboardingRailProvider rail={<PlanReceipt goal={goal} />}>
      <OnboardingFrame
        bar={{
          end: (
            <StepsBarEnd
              canSkipAll={false}
              disabled={false}
              finishLater={{ busy: false, disabled: false, onPress: noop }}
              onSkipProfile={noop}
              onStartOver={noop}
              profile={false}
            />
          ),
          middle: progress && (
            <StepDots
              className={BAR_MIDDLE_CLASS}
              current={progress.current}
              total={progress.total}
            />
          ),
          onBack: history.length > 0 ? noop : undefined,
        }}
      >
        {children}
      </OnboardingFrame>
    </OnboardingRailProvider>
  );
}

// ---- 3. diagnostic --------------------------------------------------------------------------

/** "picked": the moment "I don't know yet" is tapped, in the outline button's own pressed look. */
function usePressedDontKnow(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const id = setInterval(() => {
      const button = [...document.querySelectorAll("button")].find((b) =>
        b.querySelector("svg.lucide-circle-question-mark, svg.lucide-circle-help"),
      );
      if (button) {
        button.setAttribute("aria-expanded", "true");
        clearInterval(id);
      }
    }, 20);
    return () => clearInterval(id);
  }, [on]);
}

/** `goal=exam` asks the exam story's placement question instead of the career one. */
function DiagnosticView({ lang, state, q }: ViewProps) {
  const c = S(lang).career;
  const exam = q.get("goal") === "exam" ? S(lang).exam.placement : null;
  const number = Number(q.get("number") ?? 3);
  usePressedDontKnow(state === "picked");

  return (
    <OnboardingShell>
      <StepsBar
        current="placement"
        goal={careerGoal(lang)}
        history={["level", "buddy"]}
        steps={["placement", "plan"]}
      >
        <PlacementQuestionScreen
          answered={number - 1}
          failures={0}
          onAnswer={noop}
          onStop={noop}
          pending={false}
          question={{
            context: null,
            format: "multipleChoice",
            image: null,
            itemId: exam ? "placement-percent" : "placement-chart",
            options: exam ? [...exam.options] : [...c.diagnosticOptions],
            question: exam ? exam.question : c.diagnosticQuestion,
            skillId: exam ? "skill-percent" : "skill-chart-choice",
            visual: null,
          }}
          subject={exam ? exam.subject : c.title}
          total={COURSE_QUESTION_LIMIT}
        />
      </StepsBar>
    </OnboardingShell>
  );
}

// ---- 2. understood ---------------------------------------------------------------------------

/** What the learner said they do today, read from story.career.goalText ("I work in sales today"). */
const CURRENT_ROLE = { en: "Sales", pt: "Vendas" } as const;

function UnderstoodView({ lang }: ViewProps) {
  const c = S(lang).career;

  return (
    <OnboardingShell>
      <OnboardingFrame bar={{ onBack: noop }}>
        <UnderstoodScreen
          draft={{
            callsRequirePlus: false,
            goals: [
              {
                cutoff: null,
                draft: {
                  details: {
                    answered: ["purpose", "role"],
                    purpose: "careerChange",
                    role: CURRENT_ROLE[lang],
                    targetPosition: c.title,
                  },
                  // The name the goal keeps on every later screen (careerGoal's displayName).
                  displayName: c.title,
                  kind: "learn",
                  language: lang,
                  prompt: c.goalText,
                  title: c.title,
                },
                examDates: [],
                languageAim: null,
                regionChoices: [],
                scriptChoices: [],
                subjectIsDiscipline: false,
              },
            ],
            lockedGoals: [],
            timeZone: "America/Sao_Paulo",
          }}
          error={null}
          goal={c.goalText}
          hasAccount
          isCreating={false}
          material={{ materialMissing: false, sources: [] }}
          onConfirm={noop}
          onRevise={async () => true}
          onRewrite={noop}
          signUpHref="/login"
        />
      </OnboardingFrame>
    </OnboardingShell>
  );
}

// ---- 5. reveal ------------------------------------------------------------------------------

export function ReadyPlan({
  goal,
  revealed,
  answers = [],
}: {
  goal: GoalView;
  revealed: RevealedPlan;
  answers?: string[];
}) {
  const { next } = revealed;
  const first = next?.status === "study" ? next.block.stops[0] : null;
  const guide = toOnboardingGuide({
    aboutYouQuestions: 0,
    firstGoal: true,
    goalAnswers: answers,
    lesson: { preparationMinutes: null, state: "ready", title: first?.title ?? null },
    personalized: true,
    planQuestions: 0,
    planRevealed: true,
    questionsLater: false,
    requiredLeft: false,
    testMinutes: null,
  });

  return (
    <OnboardingShell>
      <OnboardingRailProvider rail={null}>
        <OnboardingFrame bar={{ end: null, middle: null, onBack: undefined }}>
          <PlanReveal
            actions={{
              getPlan: async () => ({ status: "ready", ...revealed }),
              markPlanRevealed: async () => ({ onboardingMissions: firstMissions({ goal, next }) }),
            }}
            firstLesson={null}
            goal={goal}
            guide={guide}
            initialPlan={revealed}
            lessonHref={(id: string) => `/learn/${id}`}
            planRevealed
            subject={goal.displayName}
            openStop={async () => true}
            run={null}
            toToday={noop}
          />
        </OnboardingFrame>
      </OnboardingRailProvider>
    </OnboardingShell>
  );
}

function RevealView({ lang }: ViewProps) {
  return (
    <ReadyPlan
      goal={careerGoal(lang)}
      revealed={{ next: firstBlock({ done: 0, lang }), plan: careerPlan(lang) }}
    />
  );
}

export const views: Record<string, (p: ViewProps) => React.ReactNode> = {
  understood: UnderstoodView,
  diagnostic: DiagnosticView,
  reveal: RevealView,
};
