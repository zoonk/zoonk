"use client";

import { BoxLink } from "@/components/app/box-link";
import { getCompanyPath } from "@/lib/company-paths";
import { useExtracted } from "next-intl";

/** Where somebody brings a conversation of their own. */
export function OwnBox({ company }: { company: string }) {
  const t = useExtracted();

  return (
    <BoxLink
      href={getCompanyPath(company, "/practice/own")}
      label={t("I have to")}
      placeholder={t("tell a customer their table is two weeks late…")}
    />
  );
}

/** Where whoever writes for the company says what its people should be ready for. */
export function MakeBox({ company }: { company: string }) {
  const t = useExtracted();

  return (
    <BoxLink
      href={getCompanyPath(company, "/practice/make")}
      label={t("Our team should be ready for")}
      placeholder={t("a customer who wants a refund after 45 days…")}
    />
  );
}
