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
export async function getSeesWords(locale: SupportedLocale) {
  const t = await getExtracted({ locale });

  const they: Record<CompanySees, string> = {
    given: t("What they gave you, the day you start and the day you finish"),
    minutes: t("Paid minutes, the same for everyone who finishes"),
    proof: t("Signatures and certificates they asked for, with how you logged in"),
    sent: t("A question you send, or a practice you pick to show"),
    teamLevel: t("How five people or more are doing, never who"),
    tests: t("“Passed” or “not yet”, when they call it a test"),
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
    theyTitle: t({ description: "Over a list of what a company sees.", message: "They see" }),
  };
}

/** The same page as plain text, kept as what somebody read on that day. */
export async function writeNotice({
  company,
  locale,
}: {
  company: string;
  locale: SupportedLocale;
}): Promise<string> {
  const [words, { line }] = await Promise.all([getSeesWords(locale), getOwnNotice(company)]);

  return [
    ...(line ? [line, ""] : []),
    words.theyTitle,
    ...COMPANY_SEES.map((id) => `- ${words.they[id]}`),
    "",
    words.onlyYouTitle,
    ...ONLY_PERSON_SEES.map((id) => `- ${words.onlyYou[id]}`),
  ].join("\n");
}
