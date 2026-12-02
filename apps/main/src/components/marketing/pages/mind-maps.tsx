import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { ReviewToday } from "../scenes/day-scenes";
import { ChapterMindMap, MindMap } from "../scenes/mind-map-scenes";
import { ScatteredNotes } from "../scenes/sticks-pains";
import { TutorChat } from "../scenes/tutor-chat-scenes";

export async function getMindMapsPage(): Promise<MarketingPageContent> {
  const [t, goals] = await Promise.all([getExtracted("marketing"), getExampleGoals()]);

  return {
    art: <ScatteredNotes />,
    beats: [
      {
        art: <MindMap />,
        body: t(
          "A mind map puts the main idea in the middle and branches out to its parts, so you see the shape before the details.",
        ),
        fix: t("The idea first, then its parts."),
        pain: t("My notes are a list, not a picture."),
      },
      {
        art: <ChapterMindMap />,
        body: t("A chapter's mind map joins its lessons, so you see how they connect."),
        fix: t("A map for each chapter too."),
        link: { label: t("How the study plan works"), slug: "study-plan" },
        pain: t("I lose track of the whole course."),
      },
      {
        art: <ReviewToday />,
        body: t(
          "Open a map to go over a lesson fast. Reviews in your day bring back what you're about to forget.",
        ),
        fix: t("A page to look over, and reviews to go with it."),
        link: { label: t("How spaced review works"), slug: "spaced-review" },
        pain: t("Before a test I don't know what to look over."),
      },
      {
        art: <TutorChat />,
        body: t(
          "Ask about any part you don't follow. The answer starts from the lesson you're on.",
        ),
        fix: t("Ask about the part that doesn't click."),
        link: { label: t("How asking works"), slug: "personal-tutor" },
        pain: t("One branch makes no sense to me."),
      },
    ],
    description: t(
      "Every Zoonk lesson and chapter has a mind map: the big idea in the middle and its parts around it, on one page. Part of every study plan. Start free.",
    ),
    example: goals["exam-prep"],
    lead: t(
      "Each lesson and each chapter has a mind map: the big idea in the middle and its parts around it, on one page.",
    ),
    pain: t("I can't see how it all fits together."),
    promise: t("Mind maps of every lesson and chapter."),
    questions: [
      {
        answer: t("Each lesson and each chapter has one. Open it from the lesson or the chapter."),
        id: "where",
        question: t("Where do I find a mind map?"),
      },
      {
        answer: t("Yes. They're part of every plan."),
        id: "free",
        question: t("Are mind maps free?"),
      },
    ],
    siblings: {
      slugs: [
        "short-lessons",
        "school-and-college",
        "learn-anything",
        "personal-tutor",
        "spaced-review",
      ],
      title: t("What mind maps work with"),
    },
    title: t("Mind maps of every lesson and chapter | Zoonk"),
  };
}
