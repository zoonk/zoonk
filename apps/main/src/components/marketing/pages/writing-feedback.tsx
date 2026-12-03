import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { MockStart } from "../scenes/mock-scenes";
import { EssayErrors, EssayFeedback, VersionChange } from "../scenes/proof-scenes";
import { UnmarkedEssay } from "../scenes/real-thing-pains";

export async function getWritingFeedbackPage(): Promise<MarketingPageContent> {
  const [t, goals] = await Promise.all([getExtracted("marketing"), getExampleGoals()]);

  return {
    art: <UnmarkedEssay />,
    beats: [
      {
        art: <EssayFeedback />,
        body: t("Each of the exam's criteria gets its score and a comment on what to do next."),
        fix: t("Scored by the criteria graders use."),
        pain: t("I don't know what the graders look for."),
      },
      {
        art: <EssayErrors />,
        body: t("We quote each language error from your text and show the fix."),
        fix: t("Language errors, quoted and fixed."),
        pain: t("My grammar loses me points."),
      },
      {
        art: <VersionChange />,
        body: t("Hand in a new version and see which criteria went up."),
        fix: t("See what changed since your last version."),
        pain: t("I rewrite it and can't tell if it's better."),
      },
      {
        art: <MockStart />,
        body: t(
          "In a practice exam, the written part runs on the same clock and is scored the same way. Mock exams come with a subscription.",
        ),
        fix: t("Write under the exam's clock."),
        link: { label: t("How mock exams work"), slug: "mock-exams" },
        pain: t("Under the clock, my essays fall apart."),
      },
    ],
    description: t(
      "Write your essay and Zoonk scores it by your exam's own criteria, with a comment on each and the language errors marked. Rewrite it and see what changed. Start free.",
    ),
    example: goals["exam-prep"],
    lead: t(
      "Write your essay and we score it by the exam's criteria, with a comment on each and the language errors marked. Rewrite it and see what changed.",
    ),
    pain: t("I write essays and nobody marks them."),
    promise: t("Writing feedback by your exam's own criteria."),
    questions: [
      {
        answer: t(
          "Exams with a written part whose criteria we can read, from national exams to language exams.",
        ),
        id: "which",
        question: t("Which exams does it work for?"),
      },
      {
        answer: t(
          "No. It's our estimate by the exam's criteria, to show what to work on. It isn't an official score.",
        ),
        id: "official",
        question: t("Is the score official?"),
      },
      {
        answer: t(
          "Writing feedback is part of every plan. Mock exams, where you write under the clock, come with a subscription.",
        ),
        id: "free",
        pricing: true,
        question: t("Is writing feedback free?"),
      },
    ],
    siblings: {
      slugs: [
        "exam-prep",
        "mock-exams",
        "language-learning",
        "mistake-review",
        "school-and-college",
      ],
      title: t({
        description:
          "Heading above links to other Zoonk features that go well with this one (such as mock exams or mistake review). It means “what to use alongside it”, not which exams or tools it is compatible with. A short heading, no question mark.",
        message: "What writing feedback works with",
      }),
    },
    title: t("Writing feedback by your exam's own criteria | Zoonk"),
  };
}
