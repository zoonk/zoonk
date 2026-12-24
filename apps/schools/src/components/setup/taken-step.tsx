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

/** Someone opened this school first. They decide who works there, so the second person asks them. */
export function TakenStep({
  canOpenApart,
  name,
  onOpenApart,
  opening,
  schoolId,
}: {
  canOpenApart: boolean;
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
      <StepPage title={t("We let them know")}>
        <p className="flex items-center gap-3 text-sm" role="status">
          <MailCheckIcon aria-hidden="true" className="text-success size-5 shrink-0" />
          {t("Their invitation comes to your email.")}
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
      title={t("Someone at {school} is already here", { school: name })}
    />
  );
}
