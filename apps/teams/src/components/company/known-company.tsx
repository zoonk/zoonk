"use client";

import { useJoin } from "@/components/join/use-join";
import { CompanyName } from "@/components/steps/company-name";
import { StepPage } from "@/components/steps/step-page";
import { type CompanyStart } from "@zoonk/core/teams/company/company-start";
import { type Joined } from "@zoonk/core/teams/joining/ask-to-join";
import { RadioChips } from "@zoonk/learn/_components/choice-chips";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { useExtracted } from "next-intl";
import { useState } from "react";

/** A company that's here already, for whoever would otherwise open it a second time. */
export function KnownCompany({
  action,
  children,
  companies,
  disabled = false,
  next,
  onJoin,
  onOpenAnother,
  toTitle,
}: {
  action: string;
  /** Under the choice, for the company that's picked. */
  children?: (company: string) => React.ReactNode;
  companies: CompanyStart["opened"];
  disabled?: boolean;
  /** The page they came for, which opens once they're in. */
  next?: string;
  onJoin: (address: string) => Promise<Joined>;
  /** Left out where they came for this company alone. */
  onOpenAnother?: () => void;
  toTitle: (company: string) => string;
}) {
  const t = useExtracted();
  const [address, setAddress] = useState(companies[0]?.address ?? "");
  const { join, pending } = useJoin(next);
  const picked = companies.find((company) => company.address === address);

  return (
    <StepPage
      bar={
        <BottomBar>
          <BottomBarActions
            secondary={
              onOpenAnother && (
                <Button disabled={pending} onClick={onOpenAnother} type="button" variant="outline">
                  {t("Open another company")}
                </Button>
              )
            }
          >
            <EnterButton
              busy={pending}
              disabled={disabled}
              onClick={() => join(() => onJoin(address))}
            >
              {action}
            </EnterButton>
          </BottomBarActions>
        </BottomBar>
      }
      mark={picked && <CompanyName {...picked} />}
      title={toTitle(picked?.name ?? "")}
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
      {children?.(picked?.name ?? "")}
    </StepPage>
  );
}
