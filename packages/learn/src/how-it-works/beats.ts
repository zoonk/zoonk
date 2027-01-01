import { type GoalView } from "@zoonk/core/goals/goal-contract";
import { useExtracted } from "next-intl";

/** One moment of studying: how it usually goes, how it goes here, and the press that turns one into the other. */
export type Beat = { action: string; here: string; key: BeatKey; usual: string };

export type BeatKey =
  | "ask"
  | "do"
  | "order"
  | "place"
  | "returns"
  | "situations"
  | "speak"
  | "start"
  | "words";

/** What each kind of goal's plan does that the usual way doesn't, in the order a learner meets it. */
export const BEATS = {
  exam: ["order", "do", "returns", "place"],
  explain: ["do", "returns"],
  language: ["situations", "speak", "words", "place"],
  learn: ["start", "do", "returns", "place"],
} as const satisfies Record<GoalView["kind"], readonly BeatKey[]>;

/** The words of every beat, for the screens and pages that tell some of them. */
export function useBeatWords(): Record<BeatKey, Omit<Beat, "key">> {
  const t = useExtracted();

  return {
    ask: {
      action: t({
        description: "[how-it-works] A button on a drawing of a question: asks the tutor about it.",
        message: "Ask",
      }),
      here: t({
        description:
          "[how-it-works] The answer to “Stuck late at night?”: in Zoonk, the learner asks the tutor about the question they're on, right there.",
        message: "Ask right on the question.",
      }),
      usual: t({
        description:
          "[how-it-works] A moment a learner knows: a question they don't understand at night, with nobody around to ask. “Ask right on the question.” answers it.",
        message: "Stuck late at night?",
      }),
    },
    do: {
      action: t({
        description:
          "[how-it-works] A button under a drawing of a video lesson: shows a lesson the learner works in with their hands. A verb.",
        message: "Try it",
      }),
      here: t({
        description:
          "[how-it-works] Follows “In a video, you watch.” and answers it, in the same rhythm: in Zoonk's lessons the learner does things.",
        message: "In a lesson, you do.",
      }),
      usual: t({
        description:
          "[how-it-works] How studying with video lessons goes. “In a lesson, you do.” answers it, in the same rhythm.",
        message: "In a video, you watch.",
      }),
    },
    order: {
      action: t({
        description:
          "[how-it-works] A button under a drawing of an exam's long list of subjects: sorts them by how much each is worth. A verb.",
        message: "Sort it",
      }),
      here: t({
        description:
          "[how-it-works] Follows “There’s too much to study.” and answers it: a plan starts with what gives the most points on the exam.",
        message: "Start with what counts most.",
      }),
      usual: t({
        description:
          "[how-it-works] What a candidate feels looking at everything their exam covers. “Start with what counts most.” answers it.",
        message: "There’s too much to study.",
      }),
    },
    place: {
      action: t({
        description:
          "[how-it-works] A button under a drawing of a week nobody studied: shows the plan when the learner comes back. A verb.",
        message: "Come back",
      }),
      here: t({
        description:
          "[how-it-works] Follows “Away for a week?” and answers it, warmly: the learner goes on from the lesson they were on, and nothing piled up.",
        message: "Your place is saved.",
      }),
      usual: t({
        description:
          "[how-it-works] A learner who didn't study for a week. Warm, never a reproach. “Your place is saved.” answers it.",
        message: "Away for a week?",
      }),
    },
    returns: {
      action: t({
        description:
          "[how-it-works] A button under a drawing of a question answered wrong: moves time on to the day it comes back. No exact number of days.",
        message: "Days later",
      }),
      here: t({
        description:
          "[how-it-works] Follows “You miss one and move on.” and answers it: in Zoonk a missed question comes back on other days until it's answered right.",
        message: "Here, it comes back until you get it.",
      }),
      usual: t({
        description:
          "[how-it-works] What usually happens to a question answered wrong: the learner sees the answer and goes to the next one. “Here, it comes back until you get it.” answers it.",
        message: "You miss one and move on.",
      }),
    },
    situations: {
      action: t({
        description:
          "[how-it-works] A button under a drawing of the word list a language course can start with: shows the lessons of this learner's own plan. A verb.",
        message: "See yours",
      }),
      here: t({
        description:
          "[how-it-works] Follows “Some courses start with a word list.” and answers it: the first lessons teach meeting someone, then ordering a drink.",
        message: "Yours starts with a conversation.",
      }),
      usual: t({
        description:
          "[how-it-works] How a language course can begin: a list of words to memorize. “Yours starts with a conversation.” answers it.",
        message: "Some courses start with a word list.",
      }),
    },
    speak: {
      action: t({
        description:
          "[how-it-works] A button under a drawing of word tiles: shows the learner saying it out loud instead. A verb.",
        message: "Say it",
      }),
      here: t({
        description:
          "[how-it-works] Follows “Tapping the right word is easy.” and answers it: in Zoonk the learner speaks.",
        message: "Here, you say it out loud.",
      }),
      usual: t({
        description:
          "[how-it-works] How many language exercises work: picking a word on the screen. “Here, you say it out loud.” answers it.",
        message: "Tapping the right word is easy.",
      }),
    },
    start: {
      action: t({
        description:
          "[how-it-works] A button under a drawing of many open browser tabs: shows the one lesson to start with. A verb.",
        message: "Show me",
      }),
      here: t({
        description:
          "[how-it-works] Follows “Ten tabs open. Which one first?” and answers it: the first lesson of the learner's plan.",
        message: "Start here.",
      }),
      usual: t({
        description:
          "[how-it-works] Somebody starting to learn a subject on their own, with many pages and videos open and no idea which to begin with. “Start here.” answers it.",
        message: "Ten tabs open. Which one first?",
      }),
    },
    words: {
      action: t({
        description:
          "[how-it-works] A button under a drawing of words fading from a list: moves time on to the days each word returns. No exact number of days.",
        message: "Days later",
      }),
      here: t({
        description:
          "[how-it-works] Follows “You learn ten words. Most are gone by Friday.” and answers it: in Zoonk each word returns on later days, before the learner forgets it.",
        message: "Here, each one comes back in time.",
      }),
      usual: t({
        description:
          "[how-it-works] How words learned from a list are forgotten within days. “Here, each one comes back in time.” answers it.",
        message: "You learn ten words. Most are gone by Friday.",
      }),
    },
  };
}
