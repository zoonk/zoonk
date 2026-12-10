import { getAppLocale } from "@/i18n/locale";
import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExampleExam } from "@/lib/public/examples/exams";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { EssayErrors, EssayFeedback, VersionChange } from "../scenes/proof-scenes";
import { getFreeQuestion } from "./shared-questions";

export async function getWritingFeedbackPage(): Promise<MarketingPageContent> {
  const freeQuestion = await getFreeQuestion();

  const [t, goals, locale] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getAppLocale(),
  ]);

  return {
    art: <EssayFeedback />,
    beats: [
      {
        art: <EssayErrors />,
        body: t("We quote each language error from your text and show the fix."),
        headline: t("Language errors, quoted and fixed."),
      },
      {
        art: <VersionChange />,
        body: t("Hand in a new version and see which criteria went up."),
        headline: t("See what changed since your last version."),
      },
    ],
    description: t(
      "Write your essay and Zoonk scores it by your exam's own criteria, with a comment on each and the language errors marked. Rewrite it and see what changed. Start free.",
    ),
    example: getExampleExam({ firstGoal: goals["exam-prep"], locale, part: "essay" }).goal,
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
      freeQuestion,
    ],
    related: ["mock-exams", "mistake-review", "personal-tutor"],
    title: t("Writing feedback by your exam's own criteria | Zoonk"),
  };
}
