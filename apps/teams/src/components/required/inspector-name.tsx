"use client";

import { StepPage } from "@/components/steps/step-page";
import { openInspectorLinkAction } from "@/lib/actions/inspector-actions";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { EnterButton } from "@zoonk/ui/components/enter-button";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useId, useState, useTransition } from "react";

const MAX_NAME = 120;

/** Whose records these are, and who's asking. The company reads the name, and the screen says so. */
export function InspectorName({ company, token }: { company: string; token: string }) {
  const t = useExtracted();
  const id = useId();
  const failed = useChangeSaveFailed();
  const [name, setName] = useState("");
  const [pending, startTransition] = useTransition();

  const open = () =>
    startTransition(async () => {
      const { data } = await safeAsync(() => openInspectorLinkAction({ name: name.trim(), token }));

      if (!data?.isOpen) {
        failed();
      }
    });

  return (
    <form
      className="contents"
      onSubmit={(event) => {
        event.preventDefault();
        open();
      }}
    >
      <StepPage
        bar={
          <BottomBar>
            <BottomBarActions>
              <EnterButton busy={pending} disabled={name.trim() === ""} size="xl" type="submit">
                {t({
                  description: "[button] Opens a company's records of training.",
                  message: "See the records",
                })}
              </EnterButton>
            </BottomBarActions>
          </BottomBar>
        }
        title={t({
          description: "Title of proof of training. {company} is a company's name.",
          message: "{company}, training records",
          values: { company },
        })}
      >
        <Field>
          <FieldLabel htmlFor={id}>{t("Your name")}</FieldLabel>
          <Input
            autoComplete="name"
            id={id}
            maxLength={MAX_NAME}
            onChange={(event) => setName(event.target.value)}
            value={name}
          />
          <p className="text-muted-foreground text-sm">
            {t({
              description:
                "Under a field for the name of somebody opening a company's records of training. {company} is that company.",
              message: "{company} sees that you opened this.",
              values: { company },
            })}
          </p>
        </Field>
      </StepPage>
    </form>
  );
}
