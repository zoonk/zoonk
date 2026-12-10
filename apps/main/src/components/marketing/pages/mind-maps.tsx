import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getFreePlanLimits } from "@zoonk/core/entitlements/plan-limits";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { ReviewToday } from "../scenes/day-scenes";
import { ChapterMindMap, MindMap } from "../scenes/mind-map-scenes";
import { TutorChat } from "../scenes/tutor-chat-scenes";

export async function getMindMapsPage(): Promise<MarketingPageContent> {
  const [t, goals] = await Promise.all([getExtracted("marketing"), getExampleGoals()]);
  const limits = getFreePlanLimits();

  return {
    art: <MindMap />,
    beats: [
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
      "Each Zoonk lesson and chapter on a subject comes with a mind map: the big idea in the middle and its parts around it, on one page. Start free.",
    ),
    example: goals["exam-prep"],
    lead: t(
      "Each lesson and chapter on a subject comes with a mind map: the big idea in the middle and its parts around it, on one page.",
    ),
    questions: [
      {
        answer: t(
          "Each lesson ends with its map. Chapter maps are on your Mind maps page: open one you have, or ask for one, even before you finish the chapter.",
        ),
        id: "where",
        question: t("Where do I find a mind map?"),
      },
      {
        answer: t(
          "Each lesson's map is. A free account gets {day} chapter maps a day, up to {month} a month.",
          {
            day: String(limits.chapterMindMapsPerDay ?? 0),
            month: String(limits.chapterMindMapsPer30Days ?? 0),
          },
        ),
        id: "free",
        pricing: true,
        question: t("Are mind maps free?"),
      },
      {
        answer: t(
          "No. Mind maps are for subjects like math, history or coding. Language lessons practice words and speaking instead.",
        ),
        id: "languages",
        question: t("Do language courses have mind maps?"),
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
    title: t("Mind maps of your lessons and chapters | Zoonk"),
  };
}
