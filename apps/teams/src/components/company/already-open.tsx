"use client";

import { EmailSeen } from "@/components/join/email-seen";
import { KnownName } from "@/components/steps/known-name";
import { enterListedAction, joinByDomainAction } from "@/lib/actions/start-actions";
import { type CompanyStart } from "@zoonk/core/teams/company/company-start";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { KnownCompany } from "./known-company";

type Known = Pick<
  React.ComponentProps<typeof KnownCompany>,
  "companies" | "next" | "onOpenAnother"
>;

/** Somebody at their email's domain opened it already, so asking them comes before opening another. */
export function AlreadyOpen({
  email,
  personName,
  ...known
}: Known & Pick<CompanyStart, "email" | "personName">) {
  const t = useExtracted();
  const locale = useAppLocale();
  const [name, setName] = useState(personName);

  return (
    <KnownCompany
      {...known}
      action={t("Ask to join")}
      disabled={name.trim() === ""}
      onJoin={(address) => joinByDomainAction(address, { locale, name })}
      toTitle={(company) =>
        t({
          description: "{company} is a company somebody else at the same workplace already opened.",
          message: "{company} is already here",
          values: { company },
        })
      }
    >
      {(company) => (
        <>
          <KnownName accountName={personName} onChange={setName} value={name} />
          <EmailSeen company={company} email={email} />
        </>
      )}
    </KnownCompany>
  );
}

/** A company put their email on its list, which is a yes already: there's nothing to ask. */
export function ListedAt(known: Known) {
  const t = useExtracted();
  const locale = useAppLocale();

  return (
    <KnownCompany
      {...known}
      action={t("Continue")}
      onJoin={(address) => enterListedAction(address, locale)}
      toTitle={(company) =>
        t({
          description:
            "{company} is a company that put whoever reads this on its list of people, so they can go in.",
          message: "{company} added you",
          values: { company },
        })
      }
    />
  );
}
