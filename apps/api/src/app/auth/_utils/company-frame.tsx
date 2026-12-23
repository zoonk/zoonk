import "server-only";
import { type AuthFrame } from "@/components/auth-frame";
import { getSignInCompany } from "@zoonk/core/brands/sites/sign-in-company";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { type ComponentProps } from "react";
import { readRedirectTo } from "./auth-redirect";

export type CompanyFrame = Pick<ComponentProps<typeof AuthFrame>, "appName" | "logo">;

/** Keeps the mark and name of the company whose site sent the person, on every step of signing in. */
export async function getCompanyFrame(
  searchParams: Promise<{ redirectTo?: string | string[] }>,
): Promise<CompanyFrame | undefined> {
  const { redirectTo } = await searchParams;
  const company = await getSignInCompany(readRedirectTo(redirectTo));

  if (!company) {
    return undefined;
  }

  const { color, logo, name } = company;

  return {
    appName: name,
    logo: <CompanyMark className="size-10" color={color} logo={logo} name={name} />,
  };
}
