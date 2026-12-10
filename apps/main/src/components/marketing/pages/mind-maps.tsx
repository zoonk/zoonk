import { MapMakerHero } from "@/components/tools/tool-heroes";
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
      "A free mind map maker: type a topic or add your notes, a PDF or a photo of a page, and get a drawn mind map to download or share. No account needed.",
    ),
    example: goals["learn-anything"],
    inset: "thin",
    questions: [
      freeQuestion,
      {
        answer: t(
          "Yes. Add a PDF, a photo of a page or your own text, and the map is made from what it says.",
        ),
        id: "notes",
        question: t("Can I make a map from my notes?"),
      },
      {
        answer: t(
          "Yes. A map made from your file is yours alone, and no one else sees it unless you share its link. You can stop sharing at any time.",
        ),
        id: "private",
        question: t("Are my files private?"),
      },
    ],
    related: ["short-lessons", "personal-tutor", "spaced-review"],
    title: t("Free mind map maker, from any topic or your notes | Zoonk"),
    tool: <MapMakerHero />,
  };
}
