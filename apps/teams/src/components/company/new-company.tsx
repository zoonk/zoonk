"use client";

import { carryNeed } from "@/components/library/carried-need";
import { giveToCompanyAction } from "@/components/try/try-actions";
import { getCompanyPath } from "@/lib/company-paths";
import { type CompanyFacts } from "@zoonk/core/teams/company/company-facts";
import { type CompanyStart } from "@zoonk/core/teams/company/company-start";
import { type CompanySite } from "@zoonk/core/teams/company/read-company-site";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { safeAsync } from "@zoonk/utils/error";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useState } from "react";
import { AlreadyOpen } from "./already-open";
import { CheckCompany } from "./check-company";
import { WorkEmail } from "./work-email";

type Place = Pick<CompanyFacts, "city" | "country" | "region">;

/** What a company's page starts from: its own site, a public page of theirs, or only a name to type. */
export type Found = {
  description: string | null;
  domain: string | null;
  facts: CompanyFacts;
  logo: string | null;
  pageId: string | null;
};

const COUNTRY_ENDINGS: Readonly<Record<string, string>> = { uk: "GB" };
const TWO_LETTERS = 2;

/** "ipe.com.br" is in Brazil, wherever whoever types it happens to be. */
function findPlace(domain: string | null, here: Place): Place {
  const ending = domain?.split(".").at(-1) ?? "";
  const code = COUNTRY_ENDINGS[ending] ?? ending.toUpperCase();

  const names =
    ending.length === TWO_LETTERS &&
    new Intl.DisplayNames("en", { fallback: "none", type: "region" }).of(code);

  return names && code !== here.country ? { city: null, country: code, region: null } : here;
}

type Step = { found: Found; name: "check" } | { name: "email" } | { name: "opened" };

/** Opens a company in two screens: whose site it is, then whether we read it right. */
export function NewCompany({
  language,
  need,
  place,
  start,
}: {
  language: SupportedLocale;
  /** What their team needs, typed before there was any account. */
  need: string | null;
  place: Place;
  start: CompanyStart;
}) {
  const router = useRouter();

  const [step, setStep] = useState<Step>(() => ({
    name: start.opened.length > 0 ? "opened" : "email",
  }));

  const toFound = ({
    pageId = null,
    site,
  }: {
    pageId?: string | null;
    site: (Omit<CompanySite, "domain"> & { domain: string | null }) | null;
  }): Found => ({
    description: site?.description ?? null,
    domain: site?.domain ?? null,
    facts: {
      ...findPlace(site?.domain ?? null, place),
      color: site?.color ?? null,
      languages: [language],
      name: site?.name ?? "",
      size: null,
      timeZone: getLocalTimeZone(),
      work: [],
    },
    logo: site?.logo ?? null,
    pageId,
  });

  /** What they tried before an account is there, ready to give. Whoever tried nothing brings their people first. */
  const openFirst = async (company: string) => {
    const { data: given } = await safeAsync(() =>
      giveToCompanyAction({ company, locale: language, need }),
    );

    carryNeed(given?.need ?? "");
    router.push(given?.href ?? `${getCompanyPath(company, "/people/add")}?new=1`);
  };

  if (step.name === "opened") {
    return (
      <AlreadyOpen
        companies={start.opened}
        onOpenAnother={() => setStep({ name: "email" })}
        personName={start.personName}
      />
    );
  }

  if (step.name === "email") {
    return (
      <WorkEmail
        domain={start.workDomain}
        onFound={(site) => setStep({ found: toFound({ site }), name: "check" })}
        onPage={({ id, ...look }) =>
          setStep({
            found: toFound({ pageId: id, site: { ...look, description: null, domain: null } }),
            name: "check",
          })
        }
        pages={start.pages}
      />
    );
  }

  return (
    <CheckCompany
      found={step.found}
      need={need}
      onBack={() => setStep({ name: "email" })}
      onOpened={openFirst}
      personName={start.personName}
    />
  );
}
