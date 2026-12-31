"use client";

import { carryNeed } from "@/components/library/carried-need";
import { giveToCompanyAction } from "@/components/try/try-actions";
import { getCompanyPath } from "@/lib/company-paths";
import { type CompanyFacts } from "@zoonk/core/teams/company/company-facts";
import { type CompanyStart } from "@zoonk/core/teams/company/company-start";
import { type CompanySite } from "@zoonk/core/teams/company/read-company-site";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { redirect, useRouter } from "@zoonk/learner-web/i18n/navigation";
import { useBrowserValue } from "@zoonk/ui/hooks/use-browser-value";
import { safeAsync } from "@zoonk/utils/error";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useEffect, useRef, useState } from "react";
import { StepsGuard } from "../steps/steps-guard";
import { AlreadyOpen, ListedAt } from "./already-open";
import { CheckCompany } from "./check-company";
import { type KeptCompany, forgetCompany, keepCompany, readKeptCompany } from "./kept-company";
import { WorkEmail } from "./work-email";

type Place = Pick<CompanyFacts, "city" | "country" | "region">;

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

type Step =
  | { found: Found; name: "check" }
  | { name: "email" }
  | { name: "listed" }
  | { name: "opened" };

/** Whoever a company put on its list is let in before anything else is asked. */
function getFirstStep({ listed, opened }: CompanyStart, kept: KeptCompany | null): Step {
  if (listed.length > 0) {
    return { name: "listed" };
  }

  if (kept) {
    return { found: kept.found, name: "check" };
  }

  return { name: opened.length > 0 ? "opened" : "email" };
}

type Props = {
  backHref: string;
  /** One they run already, for whoever didn't ask for another. */
  company: string | null;
  language: SupportedLocale;
  need: string | null;
  place: Place;
  start: CompanyStart;
};

/**
 * The server can't know what this tab kept, so it's read once the page is in the browser. With nothing kept nothing is
 * drawn again, or what somebody typed before the scripts came would be gone.
 */
export function NewCompany(props: Props) {
  const { owner } = props.start;
  const locale = useAppLocale();
  const [company, setCompany] = useState(props.company);
  const made = useRef(props.company);

  // Next.js keeps this page as it was left, so once it's behind them it leads to the company they made here.
  useEffect(() => () => setCompany(made.current), []);

  const isKept = useBrowserValue(
    () => readKeptCompany(owner) !== null,
    () => false,
  );

  if (company) {
    return redirect({ href: getCompanyPath(company), locale });
  }

  return (
    <Steps
      key={isKept ? "kept" : "new"}
      {...props}
      isKept={isKept}
      onMade={(address) => {
        made.current = address;
      }}
    />
  );
}

function Steps({
  backHref,
  isKept,
  language,
  need,
  onMade,
  place,
  start,
}: Omit<Props, "company"> & { isKept: boolean; onMade: (address: string) => void }) {
  const router = useRouter();
  const [kept, setKept] = useState(() => (isKept ? readKeptCompany(start.owner) : null));
  const [step, setStep] = useState<Step>(() => getFirstStep(start, kept));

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
      timeZone: getLocalTimeZone(),
      work: [],
    },
    logo: site?.logo ?? null,
    pageId,
  });

  const openFirst = async (company: string) => {
    const { data: given } = await safeAsync(() =>
      giveToCompanyAction({ company, locale: language, need }),
    );

    onMade(company);
    forgetCompany();
    carryNeed(given?.need ?? "");
    router.push(given?.href ?? `${getCompanyPath(company, "/people/add")}?new=1`);
  };

  const toEmail = () => {
    forgetCompany();
    setKept(null);
    setStep({ name: "email" });
  };

  const drawStep = () => {
    if (step.name === "listed") {
      return <ListedAt companies={start.listed} onOpenAnother={() => setStep({ name: "email" })} />;
    }

    if (step.name === "opened") {
      return (
        <AlreadyOpen
          companies={start.opened}
          email={start.email}
          onOpenAnother={() => setStep({ name: "email" })}
          personName={start.personName}
        />
      );
    }

    if (step.name === "email") {
      return (
        <WorkEmail
          backHref={backHref}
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
        kept={kept}
        need={need}
        onBack={toEmail}
        onKeep={(company) => keepCompany(start.owner, company)}
        onOpened={openFirst}
        personName={start.personName}
      />
    );
  };

  return <StepsGuard shown={step.name}>{drawStep()}</StepsGuard>;
}
