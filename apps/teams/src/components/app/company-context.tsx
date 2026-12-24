"use client";

import { type MyCompanies, type MyCompany } from "@zoonk/core/teams/company/my-companies";
import { createContext, use } from "react";

export type CurrentCompany = MyCompanies & {
  current: MyCompany;
  /** Signs them in on zoonk.com, whose session isn't this address's. */
  ownZoonkUrl: string;
};

const CompanyContext = createContext<Promise<CurrentCompany | null> | null>(null);

export function CompanyProvider({
  children,
  company,
}: {
  children: React.ReactNode;
  company: Promise<CurrentCompany | null>;
}) {
  return <CompanyContext value={company}>{children}</CompanyContext>;
}

/** The company on screen and what this person is there. It waits while they're being read. Null outside a company. */
export function useCompany(): CurrentCompany | null {
  const company = use(CompanyContext);
  return company && use(company);
}
