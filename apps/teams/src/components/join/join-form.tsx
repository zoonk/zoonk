"use client";

import { CompanyName } from "@/components/steps/company-name";
import { NameField } from "@/components/steps/name-field";
import { StepPage } from "@/components/steps/step-page";
import { joinWithLinkAction } from "@/lib/actions/start-actions";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { useJoin } from "./use-join";

/** The name whoever says yes will read, and nothing else. */
export function JoinForm({
  company,
  personName,
  title,
  token,
}: {
  company: { color: string | null; logo: string | null; name: string };
  personName: string;
  title: string;
  token: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const [name, setName] = useState(personName);
  const { join, pending } = useJoin();

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        join(() => joinWithLinkAction(token, { locale, name }));
      }}
    >
      <StepPage
        bar={
          <BottomBar>
            <BottomBarActions>
              <EnterButton busy={pending} disabled={name.trim() === ""} type="submit">
                {t("Ask to join")}
              </EnterButton>
            </BottomBarActions>
          </BottomBar>
        }
        mark={<CompanyName {...company} />}
        title={title}
      >
        <NameField onChange={setName} value={name} />
      </StepPage>
    </form>
  );
}
