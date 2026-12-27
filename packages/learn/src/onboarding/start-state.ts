import { type OnboardingDraftView } from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { getHandedOffGoal, getSentGoal } from "./entry/understanding-start";
import { type GoalError } from "./goal-errors";

export type StartState =
  | { error: GoalError | null; kind: "entry"; words: string }
  | { kind: "choose" }
  /** `firstQuestion`: words the learner sent with their material, asked of it as they wrote them. */
  | { firstQuestion?: string; kind: "questions" }
  | { attemptId?: string; goal: string; kind: "sending"; sentAt: number; words: string }
  /**
   * `editing`: the learner opened what was read of their goal, over the choice of how to start.
   * `withoutMaterial`: they went on without the material their words name.
   */
  | {
      draft: OnboardingDraftView;
      editing?: boolean;
      withoutMaterial?: boolean;
      turn?: number;
      kind: "draft";
      sentAt?: number;
    };

function hasUnreadMaterial({ materialMissing, sources }: OnboardingDraftView): boolean {
  return materialMissing || sources.some((source) => source.readStatus === "unreadable");
}

/** The learner's words name material they can still add; an earlier question's screen is its own. */
export function asksMaterial(state: StartState): boolean {
  if (state.kind !== "draft" || state.turn !== undefined || state.withoutMaterial) {
    return false;
  }

  const { status, understanding } = state.draft;

  return (
    status === "understood" &&
    (understanding?.status === "goals" || understanding?.status === "unclear") &&
    understanding.offersMaterial === true
  );
}

/** One goal the learner can start now is started from its choice; anything else from its card. */
export function offersChoice({
  activeGoalsLeft,
  status,
  understanding,
}: OnboardingDraftView): boolean {
  return (
    status === "understood" &&
    understanding?.status === "goals" &&
    understanding.goals.length === 1 &&
    activeGoalsLeft !== 0
  );
}

export function getInitialState({
  defaultGoal,
  initialDraft,
  takesHandedOffGoal,
}: {
  defaultGoal: string;
  initialDraft: OnboardingDraftView | null;
  takesHandedOffGoal: boolean;
}): StartState {
  if (initialDraft) {
    return {
      draft: initialDraft,
      editing: hasUnreadMaterial(initialDraft),
      kind: "draft",
      sentAt: getSentGoal(initialDraft.id)?.sentAt,
    };
  }

  const handedOff = takesHandedOffGoal ? getHandedOffGoal() : null;

  return handedOff
    ? {
        attemptId: handedOff.attemptId,
        goal: handedOff.goal,
        kind: "sending",
        sentAt: handedOff.sentAt,
        words: handedOff.goal,
      }
    : { error: null, kind: "entry", words: defaultGoal };
}

/** The draft's read goes on from the wait its send began, so its bar never starts over. */
export function toDraftState({
  current,
  draft,
}: {
  current: StartState;
  draft: OnboardingDraftView;
}): StartState {
  const sentAt =
    current.kind === "sending" || (current.kind === "draft" && current.draft.id === draft.id)
      ? current.sentAt
      : undefined;

  const editing =
    current.kind === "draft" &&
    current.draft.id === draft.id &&
    current.draft.status === "understood"
      ? current.editing
      : hasUnreadMaterial(draft);

  // An earlier question the learner went back to stays while the next one arrives.
  const turn = current.kind === "draft" && current.draft.id === draft.id ? current.turn : undefined;

  // The next question's draft has the same words, so the answer about their material holds.
  const withoutMaterial =
    current.kind === "draft" && current.draft.prompt === draft.prompt
      ? current.withoutMaterial
      : undefined;

  return { draft, editing, kind: "draft", sentAt, turn, withoutMaterial };
}

/** A read whose screen hasn't loaded still shows the wait. */
export function getScreenKey({
  readShown,
  state,
}: {
  readShown: boolean;
  state: StartState;
}): string {
  if (state.kind === "draft") {
    const read = asksMaterial(state) ? "material" : (state.turn ?? "read");
    const shown = state.editing ? "card" : read;
    const hasScreen = state.draft.status === "understood" || state.turn !== undefined;
    return readShown && hasScreen ? `${state.draft.id}:${shown}` : "wait";
  }

  return state.kind === "sending" ? "wait" : state.kind;
}

export function getBack({
  editDraft,
  question,
  showEntry,
  state,
}: {
  editDraft: (draft: OnboardingDraftView) => void;
  question: React.RefObject<HTMLTextAreaElement | null>;
  showEntry: (entry: { words: string }) => void;
  state: StartState;
}): (() => void) | undefined {
  if (state.kind === "questions" || state.kind === "choose") {
    return () =>
      showEntry({
        words:
          state.kind === "questions" ? state.firstQuestion || question.current?.value || "" : "",
      });
  }

  if (state.kind === "sending") {
    return () => showEntry({ words: state.words });
  }

  return state.kind === "draft" ? () => editDraft(state.draft) : undefined;
}
