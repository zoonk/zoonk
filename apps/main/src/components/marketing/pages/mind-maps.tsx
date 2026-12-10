import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { ExampleMindMap } from "../example-mind-map";
import { type MarketingPageContent } from "../marketing-page";
import { PhoneScreens } from "../marketing-stage";
import { getFreeQuestion } from "./shared-questions";

export async function getMindMapsPage(): Promise<MarketingPageContent> {
  const freeQuestion = await getFreeQuestion();
  const [t, goals] = await Promise.all([getExtracted("marketing"), getExampleGoals()]);

  return {
    art: <ExampleMindMap id="atom" priority />,
    beats: [
      {
        art: <ExampleMindMap id="percent" />,
        body: t("A chapter's mind map joins its lessons, so you see how they connect."),
        caption: t({
          description: "What an example mind map is about: a math topic.",
          message: "Math",
        }),
        headline: t("A map for each chapter too."),
        inset: "thin",
      },
      {
        art: (
          <PhoneScreens
            screens={[
              {
                alt: t({
                  description:
                    "Describes a picture of the app for screen readers: a study plan's next lessons.",
                  message: "A study plan's next lessons, with a short review among them.",
                }),
                screen: "plan-exam-0",
              },
            ]}
          />
        ),
        body: t(
          "Open a map to go over a lesson fast. Reviews bring back what you're about to forget.",
        ),
        headline: t("A page to look over, and reviews to go with it."),
      },
    ],
    caption: t({
      description: "What an example mind map is about: a science topic.",
      message: "Physics",
    }),
    description: t(
      "Each Zoonk lesson and chapter on a subject comes with a mind map: the big idea in the middle and its parts around it, on one page. Start free.",
    ),
    example: goals["learn-anything"],
    inset: "thin",
    questions: [
      {
        answer: t(
          "Each lesson ends with its map. Chapter maps are on your Mind maps page: open one you have, or ask for one, even before you finish the chapter.",
        ),
        id: "where",
        question: t("Where do I find a mind map?"),
      },
      freeQuestion,
    ],
    related: ["short-lessons", "personal-tutor", "spaced-review"],
    title: t("Mind maps of your lessons and chapters | Zoonk"),
  };
}
