import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { CareerPlan, LevelResult } from "../scenes/plan-scenes";
import { CertificateScene } from "../scenes/proof-scenes";
import { getFreeQuestion } from "./shared-questions";

export async function getCertificatesPage(): Promise<MarketingPageContent> {
  const freeQuestion = await getFreeQuestion();
  const [t, goals] = await Promise.all([getExtracted("marketing"), getExampleGoals()]);

  return {
    art: <CertificateScene />,
    beats: [
      {
        art: <LevelResult />,
        body: t("Language certificates follow the CEFR scale, from A1 to C2."),
        headline: t("Language levels employers know."),
      },
      {
        art: <CareerPlan />,
        body: t("The certificate comes when you finish, so it says you did the whole thing."),
        headline: t("Earned at the end of the course."),
      },
    ],
    description: t(
      "Finish a course or a language level on Zoonk and earn a certificate with its own link, to share or add to LinkedIn. It isn't an official exam result.",
    ),
    example: goals["language-learning"],
    questions: [
      {
        answer: t(
          "No. It shows what you finished on Zoonk. It isn't an official exam result or a degree.",
        ),
        id: "official",
        question: t("Is it an official certificate?"),
      },
      {
        answer: t("Yes. Each certificate has a button to add it to your LinkedIn profile."),
        id: "linkedin",
        question: t("Can I add it to LinkedIn?"),
      },
      freeQuestion,
    ],
    related: ["challenges", "conversation-practice", "study-plan"],
    title: t("Certificates for each course and level you finish | Zoonk"),
  };
}
