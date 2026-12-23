"use client";

import { type MyCompanies, type MyCompany } from "@zoonk/core/teams/company/my-companies";
import { createContext, use } from "react";

export type CurrentCompany = MyCompanies & {
  current: MyCompany;
  /** Signs them in on zoonk.com, whose session isn't this address's. */
  ownZoonkUrl: string;
};

const CompanyContext = createContext<CurrentCompany | null>(null);

export function CompanyProvider({
  children,
  value,
}: {
  children: React.ReactNode;
  value: CurrentCompany;
}) {
  return <CompanyContext value={value}>{children}</CompanyContext>;
}

/** The company on screen and what this person is there. Null while they're being read, so the frame draws their room. */
export function useCompany(): CurrentCompany | null {
  return use(CompanyContext);
}
