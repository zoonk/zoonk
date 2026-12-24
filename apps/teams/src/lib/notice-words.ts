import "server-only";
import { COMPANY_SEES, ONLY_PERSON_SEES } from "@zoonk/core/teams/what-company-sees";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { getOwnNotice } from "./reads";
import { getSeesWords } from "./sees-words";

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
