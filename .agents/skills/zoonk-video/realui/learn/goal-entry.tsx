import { getGoalFocusTestHref } from "@repo/apps/main/src/lib/focus-test/focus-test-href.ts";
import { GoalStartEntry } from "@repo/packages/learn/src/onboarding/entry/goal-attachments.tsx";
import { useStartMaterial } from "@repo/packages/learn/src/onboarding/entry/material-goal.ts";
import { type GoalAttachActions } from "@repo/packages/learn/src/onboarding/onboarding-actions.ts";
import { OnboardingShell, S, actions, noop, type ViewProps } from "./common";

const attach = actions<GoalAttachActions>({});

export function GoalBox({ hasAccount, value }: { hasAccount: boolean; value: string }) {
  const material = useStartMaterial({ restore: false });
  return (
    <OnboardingShell backHref={hasAccount ? "/today" : "/"}>
      <GoalStartEntry
        key={value}
        atGoalLimit={false}
        attach={attach}
        canAttach={hasAccount}
        defaultGoal={value}
        error={null}
        fromSharedPlan={false}
        material={material}
        onSubmit={noop}
        routes={{
          focusTest: getGoalFocusTestHref,
          lesson: ({ lessonId }) => `/learn/${lessonId}`,
          signUp: "/login",
          today: "/today",
        }}
      />
    </OnboardingShell>
  );
}

export function GoalEntryView({ lang, q }: ViewProps) {
  const text = S(lang)[q.get("goal") === "exam" ? "exam" : "career"].goalText;
  const typed = Number(q.get("typed") ?? text.length);
  return <GoalBox hasAccount={false} value={text.slice(0, Math.max(0, typed))} />;
}
