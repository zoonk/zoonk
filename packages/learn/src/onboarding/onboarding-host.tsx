"use client";

import { type ReactNode, createContext, use } from "react";
import { type PressGuard } from "../_utils/use-press-guard";

type OnboardingHost =
  | { backHref: string; barEnd: ReactNode; kind: "page" }
  | {
      header: ReactNode;
      isVisitor: boolean;
      keepsTitle: boolean;
      kind: "section";
      leads: boolean;
      titled: boolean;
    }
  | { backHref: string; kind: "task" };

const OnboardingHostContext = createContext<OnboardingHost | null>(null);

export function OnboardingPage({
  backHref,
  barEnd = null,
  children,
}: {
  backHref: string;
  barEnd?: ReactNode;
  children: ReactNode;
}) {
  return (
    <OnboardingHostContext value={{ backHref, barEnd, kind: "page" }}>
      {children}
    </OnboardingHostContext>
  );
}

/**
 * `leads` makes the screen the page's subject, as the plan's reveal is on Learn and All stages: its
 * actions pin to the bottom, as on a page of its own, and its title is the page's unless the header
 * holds one (`titled`). `keepsTitle` names the goal box under a header that has a titled section of
 * its own; anywhere else the box's own words are enough. Under it, `isVisitor` says they can start
 * without an account: a guest already has, and may have used what one can.
 */
export function OnboardingEmbedded({
  children,
  header,
  isVisitor = false,
  keepsTitle = false,
  leads = false,
  titled = false,
}: {
  children: ReactNode;
  header: ReactNode;
  isVisitor?: boolean;
  keepsTitle?: boolean;
  leads?: boolean;
  titled?: boolean;
}) {
  return (
    <OnboardingHostContext
      value={{ header, isVisitor, keepsTitle, kind: "section", leads, titled }}
    >
      {children}
    </OnboardingHostContext>
  );
}

/**
 * Draws a page's screens as a full-screen task whose ✕ leaves where the page's way back leads.
 * Outside a page it changes nothing.
 */
export function OnboardingTask({ children }: { children: ReactNode }) {
  const host = use(OnboardingHostContext);

  if (host?.kind !== "page") {
    return children;
  }

  return (
    <OnboardingHostContext value={{ backHref: host.backHref, kind: "task" }}>
      {children}
    </OnboardingHostContext>
  );
}

export function useOnboardingHost(): OnboardingHost | null {
  return use(OnboardingHostContext);
}

export function useOnboardingSection(): boolean {
  return useOnboardingHost()?.kind === "section";
}

export type TestQuestionTop = {
  answered: number;
  groups?: readonly number[];
  /** Ends the test with the answers given; absent while stopping gives no result. */
  onStop?: () => void;
  stopHint?: string;
  /** A save is out, so stopping waits for it. */
  stopWaits?: boolean;
  title: string;
  total: number;
};

export type OnboardingBar = {
  /** While a request that moves the learner on is out, Back waits with it. */
  backDisabled?: boolean;
  backLabel?: string;
  end?: ReactNode;
  leave?: { busy: boolean; disabled: boolean; onPress: () => void };
  middle?: ReactNode;
  onBack?: () => void;
  /** The learner pressed ✕, before the page changes. */
  onClose?: () => void;
  pressGuard?: PressGuard;
  test?: TestQuestionTop;
};

export const NO_BAR: OnboardingBar = {};

type OnboardingScreen = { bar: OnboardingBar; failure: ReactNode; notice: ReactNode };

export const OnboardingScreenContext = createContext<OnboardingScreen>({
  bar: NO_BAR,
  failure: null,
  notice: null,
});

export function useOnboardingScreen(): OnboardingScreen {
  return use(OnboardingScreenContext);
}

/**
 * A test's answer is final, so its header has no way back and no "⋯", whose Start over would read
 * as starting the test over: ✕, what's being tested and one segment a question.
 */
export function OnboardingTestQuestion({
  children,
  onClose,
  ...test
}: TestQuestionTop & { children: ReactNode; onClose?: () => void }) {
  const screen = useOnboardingScreen();

  return (
    <OnboardingScreenContext value={{ ...screen, bar: { onClose, test } }}>
      {children}
    </OnboardingScreenContext>
  );
}
