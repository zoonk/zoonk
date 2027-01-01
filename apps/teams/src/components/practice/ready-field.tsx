"use client";

import { carryNeed } from "@/components/library/carried-need";
import { NeedField } from "@/components/look/need-field";
import { getCompanyPath } from "@/lib/company-paths";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { useExtracted } from "next-intl";

/** Nothing is made or spent here: the next page says what it costs. */
export function ReadyField({ company }: { company: string }) {
  const t = useExtracted();
  const { push } = useRouter();

  return (
    <NeedField
      action={(data) => {
        const need = data.get("need");
        carryNeed(typeof need === "string" ? need : "");
        push(getCompanyPath(company, "/practice/make"));
      }}
      id="ready-for"
      label={t({
        description:
          "Starts the sentence somebody finishes with the conversation their team should practice.",
        message: "Our team should be ready for",
      })}
      placeholder={t({
        description:
          "The empty field's example, after “Our team should be ready for” or, on a phone, “Ready for”.",
        message: "a refund after 45 days…",
      })}
      shortLabel={t({
        description:
          "“Our team should be ready for” on a phone, where the whole sentence leaves no room to type.",
        message: "Ready for",
      })}
    />
  );
}
