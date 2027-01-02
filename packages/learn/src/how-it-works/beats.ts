import { type GoalView } from "@zoonk/core/goals/goal-contract";
import { useExtracted } from "next-intl";

export type BeatWords = { text: string; title: string };

export type BeatKey =
  | "ask"
  | "certificate"
  | "do"
  | "duel"
  | "further"
  | "map"
  | "mock"
  | "order"
  | "place"
  | "plus"
  | "returns"
  | "situations"
  | "skip"
  | "speak"
  | "start"
  | "words"
  | "yourWay";

/** What each kind of goal comes with, the most useful first: a learner can leave at any of them. */
export const BEATS = {
  exam: ["order", "do", "ask", "skip", "returns", "mock", "map", "duel", "plus", "place"],
  explain: ["do", "ask", "further", "plus"],
  language: [
    "situations",
    "speak",
    "words",
    "yourWay",
    "ask",
    "skip",
    "certificate",
    "plus",
    "place",
  ],
  learn: ["start", "do", "ask", "skip", "returns", "map", "duel", "certificate", "plus", "place"],
} as const satisfies Record<GoalView["kind"], readonly BeatKey[]>;

export function useBeatWords(): Record<BeatKey, BeatWords> {
  const t = useExtracted();

  return {
    ask: {
      text: t(
        "Your buddy knows what you’re studying and can explain it another way or give you an example.",
      ),
      title: t("Ask for help in any lesson"),
    },
    certificate: {
      text: t({
        description:
          "Under “Earn a certificate”. A level is a language's, such as A1, or a course's, such as Beginner. “One” is a certificate.",
        message: "Finish a level and get one to share with a link or add to LinkedIn.",
      }),
      title: t("Earn a certificate"),
    },
    do: {
      text: t(
        "Videos only show you. In our lessons, you move things, answer questions and try it yourself.",
      ),
      title: t("Learn by doing"),
    },
    duel: {
      text: t({
        description:
          "Under “Test yourself in a duel”. The Trickster is the character the learner duels every few lessons.",
        message:
          "Along the way, the Trickster asks you about what you learned. Answer right to win.",
      }),
      title: t("Test yourself in a duel"),
    },
    further: {
      text: t("Liked this lesson? You can go on with a full course on the subject."),
      title: t("Learn more about it"),
    },
    map: {
      text: t("When you finish a chapter, its main ideas are in one picture, ready to review."),
      title: t("Get a mind map of each chapter"),
    },
    mock: {
      text: t({
        description:
          "Under “Take mock exams like the real one”. Only learners who subscribe have them.",
        message:
          "With a subscription, practice with your exam’s subjects and a timer. Then see what to study again.",
      }),
      title: t("Take mock exams like the real one"),
    },
    order: {
      text: t("We read your exam’s official documents and put the subjects worth the most first."),
      title: t("Start with what counts most"),
    },
    place: {
      text: t("Lessons have no due dates. Come back after a week and go on from the same place."),
      title: t("Take a break anytime"),
    },
    plus: {
      text: t({
        description:
          "Under “One subscription instead of many”, and a drawing of nine study apps beside ours. “Ours” is our subscription.",
        message:
          "Ours covers study plans, mock exams, languages, essays and an AI tutor, for all your goals.",
      }),
      title: t("One subscription instead of many"),
    },
    returns: {
      text: t("Questions you miss come back on another day, until you get them right."),
      title: t("Practice what you get wrong"),
    },
    situations: {
      text: t(
        "Your first lessons teach you to meet someone, order a drink and ask for directions.",
      ),
      title: t("Learn what you’ll really say"),
    },
    skip: {
      text: t("Know a chapter already? Take a short test, and those lessons leave your plan."),
      title: t("Skip what you already know"),
    },
    speak: {
      text: t(
        "Have a conversation with a character, then see what to fix and how to say it better.",
      ),
      title: t("Practice speaking out loud"),
    },
    start: {
      text: t(
        "You don’t have to search for videos and websites. Your lessons are already in order.",
      ),
      title: t("Know what to study next"),
    },
    words: {
      text: t("Each word comes back after 1 day, then 3, then 7, so you don’t forget it."),
      title: t("Remember the words you learn"),
    },
    yourWay: {
      text: t("When you answer from memory, any sentence that means the same is right."),
      title: t("Answer in your own words"),
    },
  };
}
