"use client";

import { askToJoinAction } from "@/lib/setup-actions";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { safeAsync } from "@zoonk/utils/error";
import { MailCheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { StepPage } from "./step-page";

/**
 * Someone opened this school first. They decide who works there, so the second person asks them. With nobody
 * in it yet, our team opened it and answers.
 */
export function TakenStep({
  canOpenApart,
  isEmpty,
  name,
  onOpenApart,
  opening,
  schoolId,
}: {
  canOpenApart: boolean;
  isEmpty: boolean;
  name: string;
  onOpenApart: () => void;
  opening: boolean;
  schoolId: string;
}) {
  const t = useExtracted();
  const onFailed = useChangeSaveFailed();
  const [isAsked, setIsAsked] = useState(false);
  const [asking, startTransition] = useTransition();

  function ask() {
    startTransition(async () => {
      const { data } = await safeAsync(() => askToJoinAction(schoolId));

      if (data?.status === "asked") {
        setIsAsked(true);
      } else {
        onFailed();
      }
    });
  }

  if (isAsked) {
    return (
      <StepPage title={isEmpty ? t("We got it") : t("We let them know")}>
        <p className="flex items-center gap-3 text-sm" role="status">
          <MailCheckIcon aria-hidden="true" className="text-success size-5 shrink-0" />
          {isEmpty
            ? t("We call the school first. Then your invitation comes to your email.")
            : t("Their invitation comes to your email.")}
        </p>
      </StepPage>
    );
  }

  return (
    <StepPage
      bar={
        <BottomBar>
          <BottomBarActions
            secondary={
              canOpenApart && (
                <Button
                  busy={opening}
                  disabled={asking}
                  onClick={onOpenApart}
                  size="xl"
                  variant="outline"
                >
                  {t({
                    description:
                      "A second person opens their own separate space for a school someone else opened already.",
                    message: "Start my own",
                  })}
                </Button>
              )
            }
            stackSecondary
          >
            <EnterButton busy={asking} disabled={opening} onClick={ask}>
              {t("Ask to join")}
            </EnterButton>
          </BottomBarActions>
        </BottomBar>
      }
      title={
        isEmpty
          ? t("{school} is already here", { school: name })
          : t("Someone at {school} is already here", { school: name })
      }
    />
  );
}
