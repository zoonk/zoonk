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
      label={t({
        description:
          "Starts the sentence somebody finishes with a difficult conversation they have to have.",
        message: "I have to",
      })}
      placeholder={t({
        description: "The empty box's example, after “I have to”.",
        message: "tell a customer their table is two weeks late…",
      })}
    />
  );
}

/** Where whoever writes for the company says what its people should be ready for. */
export function MakeBox({ company }: { company: string }) {
  const t = useExtracted();

  return (
    <BoxLink
      href={getCompanyPath(company, "/practice/make")}
      label={t({
        description:
          "Starts the sentence somebody finishes with the conversation their team should practice.",
        message: "Our team should be ready for",
      })}
      placeholder={t({
        description: "The empty box's example, after “Our team should be ready for”.",
        message: "a customer who wants a refund after 45 days…",
      })}
    />
  );
}
