import { em } from "@zoonk/ui/components/poster-field";
import { getExtracted } from "next-intl/server";

/**
 * How studying usually goes, then how it goes here: one pair of lines for each thing we do
 * differently, the same wherever a page shows it. Each pair lies over the usual way drawn on school
 * paper with our own screen on top, and names no other product.
 */
export async function getUsualWords() {
  const t = await getExtracted("marketing");

  return {
    ask: t.rich({
      description:
        "[usual-way] A question somebody doesn't understand at night, with nobody to ask, then what they do in Zoonk. <em> marks the answer, on its own line.",
      message: "Stuck late at night? <em>Ask right there.</em>",
      values: { em },
    }),
    basics: t.rich({
      description:
        "[usual-way] A visitor who isn't a beginner, then how a plan in Zoonk answers: a short test finds what they know, and the plan leaves it out. <em> marks the answer, on its own line.",
      message: "Already know the basics? <em>Skip them.</em>",
      values: { em },
    }),
    conversation: t.rich({
      description:
        "[usual-way] How other language courses open, then how this one does, with what people say to each other when they meet. <em> marks the answer, on its own line.",
      message: "Some courses start with a word list. <em>Yours starts with a conversation.</em>",
      values: { em },
    }),
    mistakes: t.rich({
      description:
        "[usual-way] What usually happens to a question somebody got wrong, then what happens in Zoonk. <em> marks the answer, on its own line.",
      message: "You miss one and move on. <em>Here, it comes back.</em>",
      values: { em },
    }),
    order: t.rich({
      description:
        "[usual-way] What makes studying for an exam hard, then how Zoonk answers: plans start with the subjects that count most on the exam. <em> marks the answer, on its own line.",
      message: "There’s too much to study. <em>Start with what counts most.</em>",
      values: { em },
    }),
    place: t.rich({
      description:
        "[usual-way] A learner who didn't study for a week, then what they find in Zoonk: no lesson became late, and they go on from the one they were on. Warm, never a reproach. <em> marks the answer, on its own line.",
      message: "Away for a week? <em>Nothing piled up.</em>",
      values: { em },
    }),
    question: t.rich({
      description:
        "[usual-way] Somebody curious about a subject, lost in browser tabs, then how they start in Zoonk: a box that explains one question. <em> marks the answer, on its own line.",
      message: "Ten tabs open? <em>Start with one question.</em>",
      values: { em },
    }),
    talk: t.rich({
      description:
        "[usual-way] Over a drawing of an app's wall of 300 checked days in a row, then what matters in Zoonk: talking, out loud, with a character. Both halves in the same rhythm. <em> marks the answer, on its own line.",
      message: "Don’t count the days. <em>Count the conversations.</em>",
      values: { em },
    }),
    tool: t.rich({
      description:
        "[usual-way] How a course teaches the tools of a job, such as a database, then how Zoonk's lessons do: the learner works with the tool inside the lesson. <em> marks the answer, on its own line.",
      message: "A course shows you the tool. <em>Here, you use it.</em>",
      values: { em },
    }),
    watch: t.rich({
      description:
        "[usual-way] How studying with video lessons goes, then how Zoonk's lessons go, in the same rhythm. <em> marks the answer, on its own line.",
      message: "In a video, you watch. <em>Here, you do.</em>",
      values: { em },
    }),
    words: t.rich({
      description:
        "[usual-way] How words learned from a list are forgotten within days, then how each returns in Zoonk. <em> marks the answer, on its own line.",
      message: "Ten words today, gone by Friday? <em>Here, they come back.</em>",
      values: { em },
    }),
  };
}
