"use client";

import { CompanyName } from "@/components/steps/company-name";
import { NameField } from "@/components/steps/name-field";
import { StepPage } from "@/components/steps/step-page";
import { StepsGuard } from "@/components/steps/steps-guard";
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
import { EditFact } from "./fact-sheets";
import { type KeptCompany } from "./kept-company";
import { type Found } from "./new-company";

/** Nothing exists until "Looks right". */
export function CheckCompany({
  found,
  kept,
  need,
  onBack,
  onKeep,
  onOpened,
  personName,
}: {
  found: Found;
  need: string | null;
  /** What this tab kept from before it was loaded again. */
  kept: KeptCompany | null;
  onBack: () => void;
  onKeep: (company: KeptCompany) => void;
  /** Resolves once the next page is on its way, so the button stays busy until then. */
  onOpened: (address: string) => Promise<void>;
  /** Empty for an account made with only an email. */
  personName: string;
}) {
  const t = useExtracted();
  const failed = useChangeSaveFailed();

  const [draft, setDraft] = useState<KeptCompany>(
    () =>
      kept ?? {
        editing: found.facts.name ? null : "name",
        facts: found.facts,
        found,
        me: personName,
        typing: {},
      },
  );

  const { editing, facts, me, typing } = draft;

  const change = (changed: Partial<KeptCompany>) => {
    const next = { ...draft, ...changed };
    setDraft(next);
    onKeep(next);
  };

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
    <StepsGuard shown={editing ?? "facts"}>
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
        title={
          isRead
            ? t({
                description:
                  "[company-found] Over a company we found from its site, to check it is theirs.",
                id: "companyFound",
                message: "Is this your company?",
              })
            : t("Your company")
        }
      >
        <FactRows
          description={found.description}
          facts={facts}
          onEdit={(fact) => change({ editing: fact, typing: {} })}
        />
        {personName.trim() === "" && (
          <NameField onChange={(name) => change({ me: name })} value={me} />
        )}
        {editing && (
          <EditFact
            fact={editing}
            facts={{ ...facts, ...typing }}
            onClose={() => change({ editing: null, typing: {} })}
            onSave={(changed) =>
              change({ editing: null, facts: { ...facts, ...changed }, typing: {} })
            }
            onTyping={(changed) => change({ typing: { ...typing, ...changed } })}
          />
        )}
      </StepPage>
    </StepsGuard>
  );
}
