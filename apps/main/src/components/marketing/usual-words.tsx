import { em } from "@zoonk/ui/components/poster-field";
import { getExtracted } from "next-intl/server";

/** A headline's two lines, each a string of its own, so the same line reads the same wherever it's told. */
export function pair({ here, usual }: { here: string; usual: string }) {
  return (
    <>
      {usual} {em(here)}
    </>
  );
}

/**
 * How studying usually goes, then how it goes here: one pair of lines for each thing we do
 * differently, the same wherever a page shows it and in the story the onboarding tells
 * (`packages/learn/src/how-it-works/beats.ts`). Each pair lies over the usual way drawn on school
 * paper with our own answer on top, and names no other product.
 */
export async function getUsualWords() {
  const t = await getExtracted("marketing");

  return {
    ask: pair({
      here: t({
        description:
          "Follows “Stuck late at night?” and answers it: in Zoonk they ask the tutor about the question they're on, without leaving it.",
        message: "Ask right there.",
      }),
      usual: t({
        description:
          "A moment a visitor knows: a question they don't understand at night, with nobody to ask. “Ask right there.” answers it.",
        message: "Stuck late at night?",
      }),
    }),
    basics: pair({
      here: t({
        description:
          "Follows “Already know the basics?” and answers it: a short test finds what they know, and the plan leaves it out. “Them” is the basics.",
        message: "Skip them.",
      }),
      usual: t({
        description: "A visitor who isn't a beginner. “Skip them.” answers it.",
        message: "Already know the basics?",
      }),
    }),
    conversation: pair({
      here: t({
        description:
          "Follows “Some courses start with a word list.” and answers it: the first lessons teach meeting someone, then ordering a drink.",
        message: "Yours starts with a conversation.",
      }),
      usual: t({
        description:
          "How a language course can begin: a list of words to memorize. “Yours starts with a conversation.” answers it.",
        message: "Some courses start with a word list.",
      }),
    }),
    mistakes: pair({
      here: t({
        description:
          "Follows “You miss one and move on.” and answers it: in Zoonk a missed question comes back on other days until it's answered right.",
        message: "Here, it comes back.",
      }),
      usual: t({
        description:
          "What usually happens to a question answered wrong: the learner sees the answer and goes to the next one. “Here, it comes back.” answers it.",
        message: "You miss one and move on.",
      }),
    }),
    order: pair({
      here: t({
        description:
          "Follows “There’s too much to study.” and answers it: a plan starts with what gives the most points on the exam.",
        message: "Start with what counts most.",
      }),
      usual: t({
        description:
          "What a candidate feels looking at everything their exam covers. “Start with what counts most.” answers it.",
        message: "There’s too much to study.",
      }),
    }),
    place: pair({
      here: t({
        description:
          "Follows “Away for a week?” and answers it, warmly: no lesson became late, and the learner goes on from the one they were on.",
        message: "Nothing piled up.",
      }),
      usual: t({
        description:
          "A learner who didn't study for a week. Warm, never a reproach. “Nothing piled up.” answers it.",
        message: "Away for a week?",
      }),
    }),
    question: pair({
      here: t({
        description:
          "Follows “Ten tabs open?” and answers it: a box where the visitor types one question and gets it explained.",
        message: "Start with one question.",
      }),
      usual: t({
        description:
          "Somebody starting to learn a subject on their own, with many pages and videos open and no idea which to begin with. “Start here.” answers it.",
        message: "Ten tabs open?",
      }),
    }),
    talk: pair({
      here: t({
        description:
          "Follows “Don’t count the days.” and answers it, in the same rhythm: what matters is talking, out loud, with a character.",
        message: "Count the conversations.",
      }),
      usual: t({
        description:
          "Over a drawing of an app's wall of 300 checked days in a row. “Count the conversations.” answers it, in the same rhythm.",
        message: "Don’t count the days.",
      }),
    }),
    tool: pair({
      here: t({
        description:
          "Follows “A course shows you the tool.” and answers it: in Zoonk the learner works with the tool inside the lesson. “It” is the tool.",
        message: "Here, you use it.",
      }),
      usual: t({
        description:
          "How a course teaches the tools of a job, such as a database. “Here, you use it.” answers it.",
        message: "A course shows you the tool.",
      }),
    }),
    watch: pair({
      here: t({
        description:
          "Follows “In a video, you watch.” and answers it, in the same rhythm: in Zoonk's lessons the learner does things.",
        message: "Here, you do.",
      }),
      usual: t({
        description:
          "How studying with video lessons goes. “Here, you do.” answers it, in the same rhythm.",
        message: "In a video, you watch.",
      }),
    }),
    words: pair({
      here: t({
        description:
          "Follows “Ten words today, gone by Friday?” and answers it: in Zoonk each word returns on later days, before the learner forgets it.",
        message: "Here, they come back.",
      }),
      usual: t({
        description:
          "How words learned from a list are forgotten within days. “Here, they come back.” answers it.",
        message: "Ten words today, gone by Friday?",
      }),
    }),
  };
}
