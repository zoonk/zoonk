import { GoalEntry } from "@repo/packages/learn/src/onboarding/entry/goal-entry.tsx";
import { OnboardingShell, S, noop, type ViewProps } from "./common";

/** The goal box with the story's career goal, or its exam goal with `goal=exam`, typed up to `typed` characters. */
export function GoalEntryView({ lang, q }: ViewProps) {
  const text = S(lang)[q.get("goal") === "exam" ? "exam" : "career"].goalText;
  const typed = Number(q.get("typed") ?? text.length);
  const value = text.slice(0, Math.max(0, Math.min(text.length, typed)));

  return (
    <OnboardingShell backHref="/">
      <GoalEntry
        key={value}
        defaultGoal={value}
        error={null}
        hasAccount={false}
        onAttach={noop}
        onSubmit={noop}
        signUpHref="/login"
      />
    </OnboardingShell>
  );
}
