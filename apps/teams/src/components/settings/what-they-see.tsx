import { readWords } from "@/lib/read-words";
import { getSeesWords } from "@/lib/sees-words";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { SeesCards } from "./sees-cards";

/** What this company sees of whoever reads it, with the line it added. */
export async function WhatTheySee({
  askedByLaw,
  company,
  line,
}: {
  /** What the company said of whoever reads this. */
  askedByLaw?: readonly LawCard["name"][];
  company: { color: string | null; logo: string | null; name: string };
  line: string | null;
}) {
  const locale = await getAppLocale();
  const words = await getSeesWords({ companyName: company.name, locale });

  return (
    <div className="flex flex-col gap-6">
      {line && <p className="max-w-prose whitespace-pre-line">{line}</p>}
      <SeesCards
        askedByLaw={askedByLaw?.map((name) => readWords(name, locale)).join(", ")}
        company={company}
        words={words}
      />
    </div>
  );
}
