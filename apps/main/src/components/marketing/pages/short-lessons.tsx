import { AskHero } from "@/components/tools/tool-heroes";
import { getFeatureHref } from "@/lib/public/marketing-pages";
import { getExtracted } from "next-intl/server";
import { Cell } from "../feature-cells";
import { type FeaturePageContent } from "../feature-page";
import { IdeaPlate, Pair, Stage } from "../feature-stage";
import { b } from "../feature-words";
import { em } from "../index-hero";
import { getFeatureNames, getToolNames } from "../marketing-names";
import { Plate, Said } from "../site-pieces";
import { getAiLessonsQuestion } from "./shared-questions";

/** See also: the plan, the tutor and the mistakes, each with a real screen. */
async function AskAlso() {
  const [t, names, tools] = await Promise.all([
    getExtracted("marketing"),
    getFeatureNames(),
    getToolNames(),
  ]);

  return (
    <>
      <Cell
        href={getFeatureHref("study-plan")}
        name={tools["study-plan"].name}
        span="third"
        what={tools["study-plan"].line}
      >
        <Plate alt={t("Today’s lessons in a plan to become a data analyst.")} name="askAlsoPlan" />
      </Cell>
      <Cell
        href={getFeatureHref("personal-tutor")}
        name={names["personal-tutor"].name}
        span="third"
        what={names["personal-tutor"].line}
      >
        <Plate
          alt={t("The personal tutor answering a question about the exercise on screen.")}
          name="askAlsoTutor"
        />
      </Cell>
      <Cell
        href={getFeatureHref("mistake-review")}
        name={names["mistake-review"].name}
        span="third"
        what={names["mistake-review"].line}
      >
        <Plate
          alt={t("The mistakes notebook, with the questions you fixed.")}
          name="askAlsoNotebook"
        />
      </Cell>
    </>
  );
}

export async function getShortLessonsPage(): Promise<FeaturePageContent> {
  const [t, aiQuestion, names] = await Promise.all([
    getExtracted("marketing"),
    getAiLessonsQuestion(),
    getFeatureNames(),
  ]);

  return {
    alsoCells: <AskAlso />,
    closing: t({
      description: "The closing goal box's example on the Ask a question page, after “I want to”.",
      message: "understand how the stock market works",
    }),
    description: t(
      "Ask a question or send a photo of a page. Get a short lesson that explains it step by step, then try it yourself. No account needed.",
    ),
    headline: t.rich({
      description:
        "The Ask a question page's headline: a question becomes a short lesson. <em> marks the highlighted phrase.",
      message: "A lesson you’ll <em>actually finish.</em>",
      values: { em },
    }),
    hero: (
      <>
        <i aria-hidden="true" className="st-drop" />
        <Stage
          notes={[
            { at: 0.42, side: "left", text: t("Worked out one step at a time") },
            { at: 0.83, side: "left", text: t("Ending on the answer") },
            { at: 0.52, side: "right", text: t("Done in a few minutes") },
          ]}
        >
          <div className="st-asked">
            <Said
              lead={t({
                description:
                  "The Ask a question box's first word, before what the visitor asked, as in “Explain how percent change works”.",
                message: "Explain",
              })}
              words={t({
                description:
                  "An example question someone asked the Ask a question box, after “Explain”.",
                message: "how percent change works",
              })}
            />
          </div>
          <Pair>
            {[
              <Plate
                alt={t("A worked example: a percent change solved one step at a time.")}
                key="worked"
                name="askWorked"
              />,
              <Plate
                alt={t("The lesson complete, with the Brain Power it earned.")}
                key="done"
                name="askDone"
              />,
            ]}
          </Pair>
        </Stage>
      </>
    ),
    ideas: [
      {
        headline: t({
          description:
            "A short heading above a bike discount exercise. Invite the learner to try it themselves after an example. Aim for two short words, under 15 characters, to fit on a phone.",
          message: "Practice by doing.",
        }),
        lead: t(
          "After the example, it’s your turn. Change the discount and watch the price of the bike change. If you get stuck, a hint appears.",
        ),
        link: { name: names["short-lessons"].name, slug: "short-lessons" },
        scene: (
          <IdeaPlate
            alt={t("A slider changes the discount and shows the bike’s new price.")}
            name="askTry"
          />
        ),
      },
      {
        headline: t("A plan of them, for your goal."),
        lead: t("Tell us your goal and get a study plan of short lessons, a few at a time."),
        link: { name: names["study-plan"].name, slug: "study-plan" },
        scene: (
          <IdeaPlate
            alt={t("Today’s lessons in a plan about supply and demand, the next one ready.")}
            name="askPlan"
          />
        ),
      },
    ],
    mood: "happy",
    questions: [
      {
        answer: t(
          "Yes. Take a photo of the page and ask about it, or just send it, and the lesson explains what’s on it. It’s yours alone.",
        ),
        id: "photo",
        question: t("Can I ask about a page from my book?"),
      },
      {
        answer: t(
          "No. Type your question, or send a photo of a page, and we explain it in a short lesson.",
        ),
        id: "account",
        question: t("Do I need an account?"),
      },
      aiQuestion,
    ],
    statement: t.rich({
      description:
        "The Ask a question page's statement: the pain, then what a short lesson does. <b> marks the two sentences drawn in full ink; the middle one is lighter.",
      message:
        "<b>A search gives you ten tabs and a long video.</b> You wanted one thing explained, and you wanted to be sure you got it. <b>A short lesson does both.</b>",
      values: { b },
    }),
    title: t("Ask a question, get a short lesson that explains it | Zoonk"),
    tool: <AskHero />,
  };
}
