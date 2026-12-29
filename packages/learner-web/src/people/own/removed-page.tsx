"use client";

import { type OwnPage } from "@zoonk/core/people/profile/contract";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  NoticeCard,
  NoticeCardContent,
  NoticeCardDescription,
  NoticeCardLeading,
  NoticeCardTitle,
} from "@zoonk/learn/_components/notice-card";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { useSave } from "@zoonk/learn/_components/use-save";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { EyeOffIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { Link } from "../../i18n/navigation";
import { askForReviewAction } from "./publish-actions";

function renderRules(chunks: React.ReactNode) {
  return (
    <Link className="soft-link" href="/terms#your-page" key="rules">
      {chunks}
    </Link>
  );
}

export function RemovedNotice({ reason }: { reason: OwnPage["removedReason"] }) {
  const t = useExtracted();

  return (
    <NoticeCard className="bg-warning/10 mt-1 ring-0 [&_svg]:size-5!">
      <NoticeCardLeading>
        <EyeOffIcon />
      </NoticeCardLeading>
      <NoticeCardContent>
        <NoticeCardTitle className="text-lg leading-6 font-semibold tracking-tight">
          {t({
            description: "On one's own page, after Zoonk hid it from others for breaking a rule.",
            message: "We took your page down",
          })}
        </NoticeCardTitle>
        <NoticeCardDescription className="text-foreground text-sm leading-5">
          {reason === "impersonation" &&
            t({
              description: "Why Zoonk took somebody's page down.",
              message: "It looks like it’s about someone else.",
            })}
          {reason === "offensive" &&
            t({
              description: "Why Zoonk took somebody's page down.",
              message: "Something on it is offensive.",
            })}
          {reason === "spam" &&
            t({
              description: "Why Zoonk took somebody's page down.",
              message: "It looks like spam.",
            })}
          {(reason === "other" || reason === null) &&
            t.rich({
              description:
                "Why Zoonk took somebody's page down. <rules></rules> links to what a page can't have.",
              message: "Something on it breaks <rules>our rules</rules>.",
              values: { rules: renderRules },
            })}
        </NoticeCardDescription>
      </NoticeCardContent>
    </NoticeCard>
  );
}

/** Asking again before staff answer would tell them nothing new. */
export function ReviewButton({ isReviewAsked }: Pick<OwnPage, "isReviewAsked">) {
  const t = useExtracted();
  const saveFailed = useChangeSaveFailed();
  const { isPending, save } = useSave();
  const [isAsked, setIsAsked] = useState(isReviewAsked);

  return (
    <EnterButton
      busy={isPending}
      className="grow lg:grow-0"
      disabled={isAsked}
      onClick={() =>
        save(
          async () => {
            const isSent = await askForReviewAction();

            if (!isSent) {
              saveFailed();
            }

            return isSent;
          },
          () => {
            setIsAsked(true);

            showSuccessToast(
              t({
                description: "After somebody asks Zoonk to look again at a page it took down.",
                message: "Thanks. We’ll look at it again.",
              }),
            );
          },
        )
      }
      size="lg"
    >
      {isAsked
        ? t({
            description: "In the place of a button somebody pressed to ask for another look.",
            message: "Asked for a review",
          })
        : t({
            description: "Asks Zoonk to look again at a page it took down. A button.",
            message: "Ask for a review",
          })}
    </EnterButton>
  );
}
