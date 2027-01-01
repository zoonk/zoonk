import { type GoalView } from "@zoonk/core/goals/goal-contract";
import { useExtracted } from "next-intl";

/** One moment of studying: how it usually goes, how it goes here, and the press that turns one into the other. */
export type Beat = { action: string; here: string; key: BeatKey; usual: string };

export type BeatKey =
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
    do: {
      action: t({
        description:
          "[how-it-works] A button under a drawing of a video lesson: shows a drawing of a lesson where the learner moves things. It only shows, so never “Try it”.",
        message: "See how",
      }),
      here: t({
        description:
          "[how-it-works] Follows “In a video, you watch.” and answers it, in the same rhythm: in Zoonk's lessons the learner does things.",
        message: "Here, you do.",
      }),
      usual: t({
        description:
          "[how-it-works] How studying with video lessons goes. “Here, you do.” answers it, in the same rhythm.",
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
          "[how-it-works] Follows “Away for a week?” and answers it, warmly: no lesson became late, and the learner goes on from the one they were on.",
        message: "Nothing piled up.",
      }),
      usual: t({
        description:
          "[how-it-works] A learner who didn't study for a week. Warm, never a reproach. “Nothing piled up.” answers it.",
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
        message: "Here, it comes back.",
      }),
      usual: t({
        description:
          "[how-it-works] What usually happens to a question answered wrong: the learner sees the answer and goes to the next one. “Here, it comes back.” answers it.",
        message: "You miss one and move on.",
      }),
    },
    situations: {
      action: t({
        description:
          "[how-it-works] A button under a drawing of the word list a language course can start with: shows what the learner's first lessons are about.",
        message: "Show me",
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
          "[how-it-works] A button under a drawing of an app's wall of checked days: shows a drawing of a conversation.",
        message: "See how",
      }),
      here: t({
        description:
          "[how-it-works] Follows “Don’t count the days.” and answers it, in the same rhythm: what matters is talking, out loud, with a character.",
        message: "Count the conversations.",
      }),
      usual: t({
        description:
          "[how-it-works] Over a drawing of an app's wall of 300 checked days in a row. “Count the conversations.” answers it, in the same rhythm.",
        message: "Don’t count the days.",
      }),
    },
    start: {
      action: t({
        description:
          "[how-it-works] A button under a drawing of many open browser tabs: closes them, which leaves the one lesson to start with. A verb.",
        message: "Close them",
      }),
      here: t({
        description:
          "[how-it-works] Follows “Ten tabs open?” and answers it: the first lesson of the learner's plan.",
        message: "Start here.",
      }),
      usual: t({
        description:
          "[how-it-works] Somebody starting to learn a subject on their own, with many pages and videos open and no idea which to begin with. “Start here.” answers it.",
        message: "Ten tabs open?",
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
          "[how-it-works] Follows “Ten words today, gone by Friday?” and answers it: in Zoonk each word returns on later days, before the learner forgets it.",
        message: "Here, they come back.",
      }),
      usual: t({
        description:
          "[how-it-works] How words learned from a list are forgotten within days. “Here, they come back.” answers it.",
        message: "Ten words today, gone by Friday?",
      }),
    },
  };
}
