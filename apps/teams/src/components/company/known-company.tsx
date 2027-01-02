"use client";

import { DoorPage } from "@/components/join/door-page";
import { useJoin } from "@/components/join/use-join";
import { type CompanyStart } from "@zoonk/core/teams/company/company-start";
import { type Joined } from "@zoonk/core/teams/joining/ask-to-join";
import { RadioChips } from "@zoonk/learn/_components/choice-chips";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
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
  line,
  next,
  onJoin,
  onOpenAnother,
  toTitle,
}: {
  action: string;
  /** Under the choice, for the company that's picked. */
  children?: React.ReactNode;
  companies: CompanyStart["opened"];
  disabled?: boolean;
  line?: (company: string) => string;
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
    <DoorPage
      company={picked}
      field={
        (companies.length > 1 || children) && (
          <div className="flex flex-col gap-5">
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
            {children}
          </div>
        )
      }
      line={picked && line?.(picked.name)}
      title={toTitle(picked?.name ?? "")}
    >
      {onOpenAnother && (
        <Button
          disabled={pending}
          onClick={onOpenAnother}
          size="lg"
          type="button"
          variant="outline"
        >
          {t("Open another company")}
        </Button>
      )}
      <EnterButton
        busy={pending}
        disabled={disabled}
        onClick={() => join(() => onJoin(address))}
        size="lg"
      >
        {action}
      </EnterButton>
    </DoorPage>
  );
}
