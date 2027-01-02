"use client";

import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { notFound, unauthorized } from "next/navigation";
import { AfterPage, useOpenedCompany } from "./company-context";
import { LeadIn } from "./lead-in";
import { OpenInTheirs } from "./my-language";
import { RememberCompany } from "./remember-company";

function Door() {
  const locale = useAppLocale();
  const opened = useOpenedCompany();

  if (opened?.status === "signedOut") {
    unauthorized();
  }

  if (opened?.status === "outside") {
    return <LeadIn />;
  }

  if (opened?.status !== "open") {
    notFound();
  }

  const { address, language } = opened.company.current;

  return (
    <>
      {language && language !== locale && <OpenInTheirs language={language} />}
      <RememberCompany address={address} />
    </>
  );
}

/**
 * Beside a company's pages, so none of them waits for it: whoever isn't signed in gets `unauthorized.tsx` in place of
 * all of it, and anybody else who doesn't work there the answer of a company that doesn't exist. Each page's own
 * read asks for itself first, so nothing of the company is ever sent to them.
 */
export function CompanyDoor() {
  return (
    <AfterPage fallback={null}>
      <Door />
    </AfterPage>
  );
}
