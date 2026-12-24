"use client";

import { useJoin } from "@/components/join/use-join";
import { StepPage } from "@/components/steps/step-page";
import { joinByDomainAction } from "@/lib/actions/start-actions";
import { type CompanyStart } from "@zoonk/core/teams/company/company-start";
import { RadioChips } from "@zoonk/learn/_components/choice-chips";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";

const MAX_NAME = 80;

/** Somebody at their email's domain opened it already, so asking them comes before opening another. */
export function AlreadyOpen({
  companies,
  onOpenAnother,
  personName,
}: {
  companies: CompanyStart["opened"];
  onOpenAnother: () => void;
  personName: string;
}) {
  const t = useExtracted();
  const id = useId();
  const locale = useAppLocale();
  const [name, setName] = useState(personName);
  const [address, setAddress] = useState(companies[0]?.address ?? "");
  const { join, pending } = useJoin();
  const picked = companies.find((company) => company.address === address);

  return (
    <StepPage
      bar={
        <BottomBar>
          <BottomBarActions
            secondary={
              <Button disabled={pending} onClick={onOpenAnother} type="button" variant="outline">
                {t("Open another company")}
              </Button>
            }
          >
            <EnterButton
              busy={pending}
              disabled={name.trim() === ""}
              onClick={() => join(() => joinByDomainAction(address, { locale, name }))}
            >
              {t("Ask to join")}
            </EnterButton>
          </BottomBarActions>
        </BottomBar>
      }
      title={t({
        description: "{company} is a company somebody else at the same workplace already opened.",
        message: "{company} is already here",
        values: { company: picked?.name ?? "" },
      })}
    >
      {companies.length > 1 && (
        <RadioChips
          label={t("Your company")}
          onPick={setAddress}
          options={companies.map((company) => ({
            label: (
              <>
                <CompanyMark
                  className="size-5"
                  color={company.color}
                  isTiny
                  logo={company.logo}
                  name={company.name}
                />
                {company.name}
              </>
            ),
            value: company.address,
          }))}
          value={address}
        />
      )}
      <Field>
        <FieldLabel htmlFor={id}>{t("Your name")}</FieldLabel>
        <Input
          autoComplete="name"
          id={id}
          maxLength={MAX_NAME}
          onChange={(event) => setName(event.target.value)}
          value={name}
        />
      </Field>
    </StepPage>
  );
}
