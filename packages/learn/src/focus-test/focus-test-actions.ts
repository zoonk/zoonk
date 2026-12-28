import {
  type FocusTestLengthOffer,
  type FocusTestView,
} from "@zoonk/core/learner/placement/focus-test-contract";
import { type OnboardingMissionsView } from "@zoonk/core/onboarding-missions/onboarding-missions-contract";
import { type PlacementOutcome } from "../onboarding/onboarding-actions";
import { type PlacementTestActions } from "../placement-test/placement-test-actions";

/** Failures come back as outcomes the screens can say, never thrown errors. */
export type FocusTestActions = {
  answer: PlacementTestActions["answer"];
  /**
   * Closes the open sitting and applies every answer to the plan; with no answer yet it only skips
   * the test for now. Resolves the test as it stands after it, or null when it wasn't saved.
   */
  finish: (input: { answered?: number; attemptId?: string }) => Promise<{
    focusTest: FocusTestView | null;
    /** The onboarding missions after it, naming those the test finished. */
    onboardingMissions?: OnboardingMissionsView | null;
  } | null>;
  get: () => Promise<PlacementOutcome>;
  /** Opens a sitting of the picked length, or the one offered first; asked again, it returns the one already open. */
  start: (length?: FocusTestLengthOffer["length"]) => Promise<PlacementOutcome>;
};
