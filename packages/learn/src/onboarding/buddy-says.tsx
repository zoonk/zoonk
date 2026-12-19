"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { type ReactNode, createContext, use } from "react";
import { BuddyArt } from "../buddies/buddy-art";
import { type LearnBuddy } from "../buddies/use-buddy-name";

/** The learner's buddy, whose face says each screen's one sentence; null is the default one. */
const OnboardingBuddyContext = createContext<LearnBuddy | null>(null);

export function OnboardingBuddyProvider({
  buddy,
  children,
}: {
  buddy: LearnBuddy | null;
  children: ReactNode;
}) {
  return <OnboardingBuddyContext value={buddy}>{children}</OnboardingBuddyContext>;
}

export function useOnboardingBuddy(): LearnBuddy | null {
  return use(OnboardingBuddyContext);
}

/**
 * The buddy's one sentence under a screen's title: why it asks, or what comes next. 20px under the
 * title on every screen that has both. Its face is as wide as `GuideSteps`'s marks, so the steps
 * under it line up with it.
 */
export function BuddySays({ children, className }: { children: ReactNode; className?: string }) {
  const buddy = useOnboardingBuddy();

  return (
    <div
      className={cn("mt-4 flex items-center gap-3 first:mt-0", className)}
      data-slot="buddy-says"
    >
      <BuddyArt buddy={buddy} className="size-11 shrink-0" view="face" />
      <p className="text-muted-foreground text-base text-pretty">{children}</p>
    </div>
  );
}
