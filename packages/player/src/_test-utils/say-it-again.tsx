import { type PronunciationReviewsView } from "@zoonk/core/language/pronunciation/pronunciation-contract";
import {
  PronunciationReviewScreen,
  type PronunciationRoundActions,
} from "@zoonk/learn/language/pronunciation/pronunciation-review-screen";
import { renderLearnScreen } from "./learn-screen";

/** A 'Say it again' take of "still": right, or wrong and held open for a dispute. */
export function stillTake(
  disputeId: string | null,
): Awaited<ReturnType<PronunciationRoundActions["answer"]>> {
  return {
    grade: {
      attemptId: disputeId ?? crypto.randomUUID(),
      disputeId,
      isCorrect: disputeId === null,
      pieces: [
        { heard: null, status: null, text: "Is the apartment " },
        disputeId
          ? { heard: "steel", status: "different", text: "still" }
          : { heard: null, status: "correct", text: "still" },
        { heard: null, status: null, text: " available?" },
      ],
    },
    status: "graded",
  };
}

export function renderSayItAgain(actions: PronunciationRoundActions, count = 1) {
  const reviews: PronunciationReviewsView = {
    goalId: crypto.randomUUID(),
    language: "en",
    nextDay: null,
    sentences: Array.from({ length: count }, () => ({
      audioUrl: null,
      id: crypto.randomUUID(),
      pieces: [
        { focus: false, text: "Is the apartment " },
        { focus: true, text: "still" },
        { focus: false, text: " available?" },
      ],
      respelling: "STIL",
      romanization: null,
      tip: null,
      word: "still",
    })),
  };

  renderLearnScreen(
    <PronunciationReviewScreen actions={actions} exitHref="/today" reviews={reviews} />,
  );
}
