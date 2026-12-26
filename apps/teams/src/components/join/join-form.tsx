"use client";

import { CompanyName } from "@/components/steps/company-name";
import { KnownName } from "@/components/steps/known-name";
import { StepPage } from "@/components/steps/step-page";
import { joinWithLinkAction } from "@/lib/actions/start-actions";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { useJoin } from "./use-join";

export function JoinForm({
  company,
  isKnown,
  personName,
  title,
  token,
}: {
  company: { color: string | null; logo: string | null; name: string };
  /** The company has them already, so nobody is asked. */
  isKnown: boolean;
  personName: string;
  title: string;
  token: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const [name, setName] = useState(personName);
  const { join, pending } = useJoin();

  return (
    <StepPage
      bar={
        <BottomBar>
          <BottomBarActions>
            <EnterButton
              busy={pending}
              disabled={!isKnown && name.trim() === ""}
              onClick={() => join(() => joinWithLinkAction(token, { locale, name }))}
            >
              {isKnown ? t("Continue") : t("Ask to join")}
            </EnterButton>
          </BottomBarActions>
        </BottomBar>
      }
      mark={<CompanyName {...company} />}
      title={title}
    >
      {!isKnown && <KnownName accountName={personName} onChange={setName} value={name} />}
    </StepPage>
  );
}
