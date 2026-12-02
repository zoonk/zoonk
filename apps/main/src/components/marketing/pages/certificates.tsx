import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { getExtracted } from "next-intl/server";
import { type MarketingPageContent } from "../marketing-page";
import { ChallengeScene } from "../scenes/challenge-scenes";
import { CareerPlan, LevelResult } from "../scenes/plan-scenes";
import { CertificateScene } from "../scenes/proof-scenes";
import { EmptyFrame } from "../scenes/real-thing-pains";

export async function getCertificatesPage(): Promise<MarketingPageContent> {
  const [t, goals] = await Promise.all([getExtracted("marketing"), getExampleGoals()]);

  return {
    art: <EmptyFrame />,
    beats: [
      {
        art: <CertificateScene />,
        body: t("Each certificate has its own page that anyone with the link can open."),
        fix: t("A certificate with its own link."),
        pain: t("Nobody believes I studied."),
      },
      {
        art: <LevelResult />,
        body: t("Language certificates follow the CEFR scale, from A1 to C2."),
        fix: t("Language levels employers know."),
        link: { label: t("How language learning works"), slug: "language-learning" },
        pain: t("I want my level in words people understand."),
      },
      {
        art: <CareerPlan />,
        body: t("The certificate comes when you finish, so it says you did the whole thing."),
        fix: t("Earned at the end of the course."),
        link: { label: t("How a career plan works"), slug: "career-change" },
        pain: t("Starting a course proves nothing."),
      },
      {
        art: <ChallengeScene fight="part" />,
        body: t("Each part of a course ends with a bigger challenge, and you have to win it."),
        fix: t("Each part ends with a challenge."),
        link: { label: t("How challenges work"), slug: "challenges" },
        pain: t("Anyone can click through a course."),
      },
    ],
    description: t(
      "Finish a course or a language level on Zoonk and earn a certificate with its own link, to share or add to LinkedIn. It isn't an official exam result.",
    ),
    example: goals["language-learning"],
    lead: t(
      "Finish a course or a language level and earn a certificate with its own link, to share or add to LinkedIn. It isn't an official exam result.",
    ),
    pain: t("I learned it, and I have nothing to show for it."),
    promise: t("Certificates for each course and level you finish."),
    questions: [
      {
        answer: t("You earn them on every plan. Opening them to share comes with a subscription."),
        id: "free",
        pricing: true,
        question: t("Are certificates free?"),
      },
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
    ],
    siblings: {
      slugs: ["career-change", "language-learning", "challenges", "learn-anything", "study-plan"],
      title: t("What certificates work with"),
    },
    title: t("Certificates for each course and level you finish | Zoonk"),
  };
}
