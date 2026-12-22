import { getAppLocale } from "@/i18n/locale";
import { getExtracted } from "next-intl/server";
import { ExampleTabs } from "../example-tabs";
import { type FeaturePageContent } from "../feature-page";
import { IdeaPlate, Pair, Stage, stagePicture } from "../feature-stage";
import { b } from "../feature-words";
import { em } from "../index-hero";
import { Plate } from "../site-pieces";
import { getFreeQuestion } from "./shared-questions";

const COMPOSER_CENTER_FROM_BOTTOM = 34;

/** The tutor at work under the box: the question the learner is on, and its answer about it. */
async function TutorHero() {
  const [t, locale] = await Promise.all([getExtracted("marketing"), getAppLocale()]);
  const lesson = stagePicture({ locale, name: "tutorHeroLesson" });
  const reply = stagePicture({ locale, name: "tutorHeroCustomers" });
  const composer = (lesson.height + reply.height) / 2 - reply.inset - COMPOSER_CENTER_FROM_BOTTOM;

  return (
    <ExampleTabs
      label={t("Examples")}
      tabs={[
        {
          id: "why",
          name: t({
            description: "A tab that shows an example question a learner asks the tutor.",
            message: "Why does it work?",
          }),
        },
        {
          id: "business",
          name: t({
            description:
              "A tab that shows an example question a learner asks the tutor about their own case: their own small business.",
            message: "What about my business?",
          }),
        },
      ]}
    >
      {[
        <Stage
          key="why"
          notes={[
            { at: 0.26, side: "left", text: t("It sees the question you’re on") },
            { at: 0.56, side: "left", text: t("And the answer you picked") },
            { at: 0.56, side: "right", text: t("It explains with the same numbers") },
            { at: 0.85, side: "right", text: t("Then ask whatever comes next") },
          ]}
        >
          <Pair>
            {[
              <Plate
                alt={t(
                  "A lesson’s question on percent change, a town growing from 40,000 to 50,000 people, with the learner’s answer picked.",
                )}
                key="question"
                name="tutorHeroQuestion"
              />,
              <Plate
                alt={t(
                  "The tutor answering why a percent change divides by where it started, with the same town’s numbers.",
                )}
                key="why"
                name="tutorHeroWhy"
              />,
            ]}
          </Pair>
        </Stage>,
        <Stage
          key="business"
          notes={[
            { at: 0.22, side: "left", text: t("It sees the lesson you’re on") },
            { at: 0.55, side: "right", text: t("It answers about your own case") },
            {
              at: composer / lesson.height,
              side: "right",
              text: t("Then ask whatever comes next"),
            },
          ]}
        >
          <Pair>
            {[
              <Plate
                alt={t("A lesson’s screen on where a business’s first customers come from.")}
                key="lesson"
                name="tutorHeroLesson"
              />,
              <Plate
                alt={t(
                  "A learner who bakes cakes at home asks how to find first customers, and the tutor answers about their bakery.",
                )}
                key="customers"
                name="tutorHeroCustomers"
              />,
            ]}
          </Pair>
        </Stage>,
      ]}
    </ExampleTabs>
  );
}

export async function getPersonalTutorPage(): Promise<FeaturePageContent> {
  const [t, freeQuestion] = await Promise.all([getExtracted("marketing"), getFreeQuestion()]);

  const example = t({
    description: "The goal box's example on the Personal tutor page, after “I want to”.",
    message: "get better at math",
  });

  return {
    closing: example,
    description: t(
      "Zoonk’s personal tutor can explain your exercise with a diagram or a table. Keep that change for your next lessons. Start free.",
    ),
    example,
    headline: t.rich({
      description:
        "The Personal tutor page's headline: in a lesson, you can ask about the exercise on screen. <em> marks the highlighted phrase.",
      message: "Ask about the question <em>you’re on.</em>",
      values: { em },
    }),
    hero: <TutorHero />,
    ideas: [
      {
        headline: t("Didn’t click? Ask it another way."),
        label: t({
          description: "The word beside an idea's number: asking the tutor again, differently.",
          message: "Another way",
        }),
        lead: t("Ask for another example, a simpler explanation or the next step."),
        scene: (
          <IdeaPlate
            alt={t(
              "A learner asks for another example, and the tutor gives one with a class of students.",
            )}
            name="tutorAnother"
          />
        ),
      },
      {
        headline: t("Tell it how you learn. Your lessons change."),
        label: t({
          description:
            "The word beside an idea's number: asking the tutor to teach the learner's way, such as with drawings.",
          message: "Your way",
        }),
        lead: t(
          "Ask for a diagram or a table. If it helps, keep it here and in your next lessons. You can undo the change.",
        ),
        scene: (
          <IdeaPlate
            alt={t(
              "The tutor draws the town’s growth as two bars and offers to use drawings in future lessons.",
            )}
            name="tutorWay"
          />
        ),
      },
      {
        headline: t("It can change your plan, when you ask."),
        label: t({
          description: "The word beside an idea's number: the tutor and the learner's study plan.",
          message: "Your plan",
        }),
        lead: t("Ask for more practice on something, and it offers the change for you to accept."),
        scene: (
          <IdeaPlate
            alt={t(
              "The tutor offering more practice on percentages, with buttons to change the plan or not now.",
            )}
            name="tutorPractice"
          />
        ),
      },
      {
        headline: t("It remembers what helps you."),
        label: t({
          description:
            "The word beside an idea's number: what the tutor remembers about the learner.",
          message: "Your memory",
        }),
        lead: t("See what it remembers about you, change any of it, or turn memory off."),
        scene: (
          <IdeaPlate
            alt={t(
              "What the tutor remembers about a learner: their goals, how they learn best and what they like, with memory switched on.",
            )}
            name="tutorMemory"
          />
        ),
      },
    ],
    mood: "think",
    questions: [
      {
        answer: t(
          "No. Your personal tutor is the AI study buddy you choose in the app. It uses your lesson, your answer and your plan to help you. AI can make mistakes.",
        ),
        id: "person",
        question: t("Is it a real person?"),
      },
      {
        answer: t("Yes. You see what it remembers, undo any of it, or turn memory off."),
        id: "memory",
        question: t("Can I take back what it remembers?"),
      },
      {
        answer: t(
          "Yes. Ask during a lesson, or open “{setting}” in settings and write what helps you, like “Use examples from astronomy.” You can edit or remove it.",
          { setting: t("How you learn") },
        ),
        id: "way",
        question: t("Can I tell it how I like to learn?"),
      },
      freeQuestion,
    ],
    related: ["mistake-review", "short-lessons", "mind-maps"],
    statement: t.rich({
      description:
        "The Personal tutor page's statement: the pain, then what we do. <b> marks the two sentences drawn in full ink; the middle one is lighter.",
      message:
        "<b>Getting stuck is where most people stop.</b> A textbook can’t tell which line lost you, and at 11 pm there’s nobody to ask. <b>Now there is.</b>",
      values: { b },
    }),
    title: t("Personal tutor: ask about the exercise you’re on | Zoonk"),
  };
}
