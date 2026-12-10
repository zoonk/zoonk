import { getCertificateStory } from "@/components/demo/demo-certificate-story";
import { getAppLocale } from "@/i18n/locale";
import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { getExtracted } from "next-intl/server";
import { CertificateTry } from "../certificate-try";
import { type MarketingPageContent } from "../marketing-page";
import { PhoneScreens } from "../marketing-stage";
import { getFreeQuestion } from "./shared-questions";

export async function getCertificatesPage(): Promise<MarketingPageContent> {
  const [t, locale, goals, course, freeQuestion] = await Promise.all([
    getExtracted("marketing"),
    getAppLocale(),
    getExampleGoals(),
    getCertificateStory("course"),
    getFreeQuestion(),
  ]);

  const date = formatIsoDate({
    isoDate: course.completedOn,
    locale,
    role: "sentence",
    today: course.completedOn,
    year: "always",
  });

  return {
    art: (
      <CertificateTry
        date={date}
        example={course.recipientName ?? ""}
        label={t({
          description:
            "The label of a field where a visitor types their name to see it on an example certificate.",
          message: "Your name",
        })}
        title={course.title ?? ""}
      />
    ),
    beats: [
      {
        art: (
          <PhoneScreens
            screens={[
              {
                alt: t({
                  description:
                    "Describes a picture of the app for screen readers: a certificate's page.",
                  message:
                    "A certificate's page: who earned it, the certificate and the topics it covers.",
                }),
                screen: "certificate-course",
              },
            ]}
          />
        ),
        body: t("Share a link to it: anyone who opens it sees it was issued by Zoonk."),
        caption: t({
          description: "What an example shows: the page of a certificate for a course.",
          message: "A course certificate",
        }),
        headline: t("A page anyone can check."),
      },
      {
        art: (
          <PhoneScreens
            screens={[
              {
                alt: t({
                  description:
                    "Describes a picture of the app for screen readers: a language certificate's page.",
                  message:
                    "A language certificate's page: the level finished and what the learner can do.",
                }),
                screen: "certificate-language",
              },
            ]}
          />
        ),
        body: t("Finish a language level, and the certificate names it and lists what you can do."),
        caption: t({
          description: "What an example shows: the page of a certificate for a language level.",
          message: "A language certificate",
        }),
        headline: t("Language levels, named."),
      },
    ],
    caption: t({
      description: "What an example shows: a certificate, with a field to type your name on it.",
      message: "A certificate with your name",
    }),
    description: t(
      "Finish a course or a language level on Zoonk and earn a certificate with your name, to share with a link or add to LinkedIn. Start free.",
    ),
    example: goals["career-change"],
    inset: "thin",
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
