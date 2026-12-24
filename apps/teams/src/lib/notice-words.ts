import "server-only";
import {
  COMPANY_SEES,
  type CompanySees,
  ONLY_PERSON_SEES,
  type OnlyPersonSees,
} from "@zoonk/core/teams/what-company-sees";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";
import { getOwnNotice } from "./reads";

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

/** The same page as plain text, kept as what somebody read on that day. */
export async function writeNotice({
  company,
  companyName,
  locale,
}: {
  company: string;
  companyName: string;
  locale: SupportedLocale;
}): Promise<string> {
  const [words, { line }] = await Promise.all([
    getSeesWords({ companyName, locale }),
    getOwnNotice(company),
  ]);

  return [
    ...(line ? [line, ""] : []),
    words.onlyYouTitle,
    ...ONLY_PERSON_SEES.map((id) => `- ${words.onlyYou[id]}`),
    "",
    words.theyTitle,
    ...COMPANY_SEES.map((id) => `- ${words.they[id]}`),
  ].join("\n");
}
