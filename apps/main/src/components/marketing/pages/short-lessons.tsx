import { AskHero } from "@/components/tools/tool-heroes";
import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { TryDemo } from "../demo-action";
import { type MarketingPageContent } from "../marketing-page";
import { PhoneScreens } from "../marketing-stage";
import { getAiLessonsQuestion, getFreeQuestion } from "./shared-questions";

export async function getShortLessonsPage(): Promise<MarketingPageContent> {
  const [t, goals, aiQuestion, freeQuestion] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getAiLessonsQuestion(),
    getFreeQuestion(),
  ]);

  const question = t(
    "A short lesson's question on percent change, with three answers to choose from.",
  );

  return {
    action: (
      <TryDemo
        label={t({
          description: "Opens a short example lesson a visitor can try.",
          message: "Try a lesson",
        })}
        screen="lesson-try"
      />
    ),
    art: <PhoneScreens priority screens={[{ alt: question, screen: "exam-question" }]} />,
    beats: [
      {
        art: (
          <PhoneScreens
            screens={[
              { alt: question, screen: "exam-question" },
              {
                alt: t({
                  description:
                    "Describes a picture of the app for screen readers: a worked example.",
                  message: "A worked example: a percent change solved one step at a time.",
                }),
                screen: "lesson-worked",
              },
              {
                alt: t({
                  description:
                    "Describes a picture of the app for screen readers: a lesson screen with a chart.",
                  message: "A lesson screen with a bar chart of sales by month.",
                }),
                screen: "lesson-chart",
              },
            ]}
          />
        ),
        body: t("Questions to answer, examples worked out step by step, and charts to read."),
        caption: t({
          description:
            "What an example shows: screens from inside one short lesson (three side by side on a computer, one on a phone).",
          message: "Inside one lesson",
        }),
        headline: t("Every lesson does something different."),
      },
      {
        art: (
          <PhoneScreens
            screens={[
              {
                alt: t({
                  description:
                    "Describes a picture of the app for screen readers: the end of a lesson.",
                  message: "A finished lesson: Brain Power earned and the minutes it took.",
                }),
                screen: "lesson-done",
              },
            ]}
          />
        ),
        body: t("Do one on a busy day or several on a free one."),
        caption: t({
          description: "What an example shows: the end of a lesson.",
          message: "Lesson complete",
        }),
        headline: t("Done in a few minutes."),
      },
    ],
    caption: t({
      description: "What an example shows: a question in a short lesson.",
      message: "A lesson on percent change",
    }),
    description: t(
      "Ask any question, or send a photo of a page, and get it explained in a short lesson with something to do on every screen. Free, no account needed.",
    ),
    example: goals["learn-anything"],
    questions: [
      {
        answer: t(
          "Yes. Take a photo of the page and ask about it, or just send it, and the lesson explains what's on it. It's yours alone.",
        ),
        id: "photo",
        question: t("Can I ask about a page from my book?"),
      },
      aiQuestion,
      freeQuestion,
    ],
    related: ["study-plan", "mind-maps", "mistake-review"],
    title: t("Ask a question, get a short lesson that explains it | Zoonk"),
    tool: <AskHero />,
  };
}
