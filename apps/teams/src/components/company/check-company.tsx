"use client";

import { CompanyName } from "@/components/steps/company-name";
import { NameField } from "@/components/steps/name-field";
import { StepPage } from "@/components/steps/step-page";
import { openCompanyAction } from "@/lib/actions/start-actions";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { FactRows } from "./fact-rows";
import { EditFact, type FactId } from "./fact-sheets";
import { type Found } from "./new-company";

/** What we read, each line one press from being put right. Nothing exists until "Looks right". */
export function CheckCompany({
  found,
  need,
  onBack,
  onOpened,
  personName,
}: {
  found: Found;
  /** What their team needs, typed before there was any account. The company's first day starts from it. */
  need: string | null;
  onBack: () => void;
  /** Resolves once the next page is on its way, so the button stays busy until then. */
  onOpened: (address: string) => Promise<void>;
  /** Empty for an account made with only an email. */
  personName: string;
}) {
  const t = useExtracted();
  const failed = useChangeSaveFailed();
  const [facts, setFacts] = useState(found.facts);
  const [me, setMe] = useState(personName);
  const [editing, setEditing] = useState<FactId | null>(found.facts.name ? null : "name");
  const [opening, startTransition] = useTransition();
  const isRead = found.facts.name !== "";

  const open = () =>
    startTransition(async () => {
      const { data: opened } = await safeAsync(() =>
        openCompanyAction({
          ...facts,
          domain: found.domain,
          need,
          pageId: found.pageId,
          personName: me.trim(),
        }),
      );

      if (opened?.status === "opened") {
        await safeAsync(() => onOpened(opened.address));
      } else if (opened?.status === "limited") {
        showErrorToast(t("You opened five companies today. Open more tomorrow."));
      } else {
        failed();
      }
    });

  return (
    <StepPage
      bar={
        <BottomBar>
          <BottomBarActions
            secondary={
              <Button disabled={opening} onClick={onBack} type="button" variant="outline">
                {t("Back")}
              </Button>
            }
          >
            <EnterButton
              busy={opening}
              disabled={facts.name === "" || me.trim() === ""}
              onClick={open}
            >
              {isRead ? t("Looks right") : t("Continue")}
            </EnterButton>
          </BottomBarActions>
        </BottomBar>
      }
      mark={facts.name && <CompanyName color={facts.color} logo={found.logo} name={facts.name} />}
      title={isRead ? t("Is this your company?") : t("Your company")}
    >
      <FactRows description={found.description} facts={facts} onEdit={setEditing} />
      {personName.trim() === "" && <NameField onChange={setMe} value={me} />}
      {editing && (
        <EditFact
          fact={editing}
          facts={facts}
          onClose={() => setEditing(null)}
          onSave={(changed) => {
            setFacts({ ...facts, ...changed });
            setEditing(null);
          }}
        />
      )}
    </StepPage>
  );
}
