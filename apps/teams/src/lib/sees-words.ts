import { type CompanySees, type OnlyPersonSees } from "@zoonk/core/teams/what-company-sees";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";

/** The one list of what a company sees of somebody, in that person's words. */
export async function getSeesWords({
  companyName,
  locale,
}: {
  companyName: string;
  locale: SupportedLocale;
}) {
  const t = await getExtracted({ locale });

  const they: Record<CompanySees, string> = {
    askedByLaw: t("Whether you’re under 18, where a law asks"),
    email: t("The email you log in with"),
    excused: t("Why you were excused from a course. An inspector can read it too"),
    face: t("Your photo, or the face you pick instead"),
    given: t("What you were given, and the days you start and finish"),
    minutes: t("Your paid time, the same as everyone’s"),
    proof: t("Signatures and certificates you were asked for, and how you logged in"),
    sent: t("A question you send to a colleague, or a practice you show"),
    teamLevel: t("Results of five people or more together, with no names"),
    tests: t("“Passed” or “not yet” on a test"),
  };

  const onlyYou: Record<OnlyPersonSees, string> = {
    answers: t("Your answers, and what you got wrong"),
    ownLearning: t("What you learn for yourself"),
    practice: t("Everything you said in practice"),
    questions: t("What you ask the app"),
  };

  return {
    onlyYou,
    onlyYouTitle: t({ description: "Over a list of what no company sees.", message: "Only you" }),
    they,
    theyTitle: t({
      description: "Over a list of what a company sees. {company} is its name.",
      message: "{company} sees",
      values: { company: companyName },
    }),
  };
}
