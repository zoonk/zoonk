import "server-only";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";

/**
 * What a company's page is called, unless its own name says it's an academy already. The caller
 * gives the language, since Next.js can't read the route's in a route handler.
 */
export async function getAcademyName({
  company,
  locale,
}: {
  company: string;
  locale: SupportedLocale;
}): Promise<string> {
  const t = await getExtracted({ locale });

  const toName = (name: string) =>
    t({
      description:
        "The name of the page where a company teaches its customers. {company} is the company's name, like “Halden Bikes”: put it wherever your language puts a name beside “academy”.",
      message: "{company} Academy",
      values: { company: name },
    });

  const word = toName("").trim().toLowerCase();
  const named = company.toLowerCase();
  return named.includes("academy") || named.includes(word) ? company : toName(company);
}
