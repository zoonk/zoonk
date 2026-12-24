import { type TutorIdentity } from "@zoonk/learn/conversation/tutor-identity";
import { useExtracted } from "next-intl";

type TutorWords = {
  about: string;
  /** What it offers once somebody missed the same idea twice. */
  another: string;
  ask: string;
  askAboutAnswer: string;
  askAboutQuestion: string;
  askAboutScreen: string;
  /** On the button that opens it. */
  button: string;
  offer: string;
  questions: string;
};

/** Plain help has no name, so its words are whole sentences and never a buddy's with a noun in place of the name. */
function useHelpWords(): TutorWords {
  const t = useExtracted();

  return {
    about: t({
      description: "Under the help of a lesson at work, before somebody asks anything.",
      message:
        "AI answers from this lesson and your company’s rules, and can make mistakes. Nobody sees what you ask, and it isn’t kept.",
    }),
    another: t("This can be explained another way"),
    ask: t({
      description: "Placeholder of a field that asks for help.",
      message: "Ask a question",
    }),
    askAboutAnswer: t("Ask about your answer"),
    askAboutQuestion: t("Ask about this question"),
    askAboutScreen: t("Ask about this screen"),
    button: t({
      description: "[lesson-help] Name of the help inside a lesson, on its button and its panel.",
      id: "lessonHelp",
      message: "Help",
    }),
    offer: t("Taking your time? This can be explained another way."),
    questions: t("Your questions"),
  };
}

function useBuddyWords(name: string): TutorWords {
  const t = useExtracted();
  const ask = t("Ask {name}", { name });

  return {
    about: t("{name} is an AI study buddy and can make mistakes.", { name }),
    another: t("{name} can explain this another way.", { name }),
    ask,
    askAboutAnswer: t("Ask {name} about your answer", { name }),
    askAboutQuestion: t("Ask {name} about this question", { name }),
    askAboutScreen: t("Ask {name} about this screen", { name }),
    button: ask,
    offer: t("Taking your time? {name} can explain it another way.", { name }),
    questions: t("Questions to {name}", { name }),
  };
}

/** What the lesson's tutor says of itself, with the buddy's name or as plain help. */
export function useTutorWords({ isHelp, name }: TutorIdentity): TutorWords {
  const help = useHelpWords();
  const buddy = useBuddyWords(name);
  return isHelp ? help : buddy;
}
