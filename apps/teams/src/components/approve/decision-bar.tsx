"use client";

import { useChange } from "@/components/use-change";
import {
  approveAction,
  declineAction,
  makeMediaAction,
  resumeAction,
} from "@/lib/actions/proposal-actions";
import { getCompanyPath } from "@/lib/company-paths";
import { EditTextDialog } from "@zoonk/learn/_components/edit-text-dialog";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { decideWithPasskey } from "@zoonk/review/decide-with-passkey";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { safeAsync } from "@zoonk/utils/error";
import { MAIN_URL } from "@zoonk/utils/url";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";

const MAX_WHY = 1000;

export type Decision = {
  batchId: string | null;
  company: string;
  /** Whoever runs the company decides what reaches people. */
  mayApprove: boolean;
  /**
   * Its pictures and recordings, which it can't be approved without. `needed`: they wait for a press, at `price`.
   * `full`: that press was made, and the month's limit holds them.
   */
  media: "full" | "making" | "needed" | null;
  organizationId: string;
  /** About what they add to the bill. */
  price: string | null;
  /** Lessons or conversations nobody opened yet. */
  isUnread: boolean;
  proposalId: string;
  reviewed: string;
  state: "applied" | "approved" | "declined" | "waiting" | "withdrawn";
};

/** Why a yes, or what it was meant to do, didn't go through. */
function useNotices(): (reason: string) => string {
  const t = useExtracted();

  const words: Readonly<Record<string, string>> = {
    approvalRefused: t("That passkey wasn’t accepted. Use one of your own."),
    changed: t("Your AI changed this since you opened it. Read it again."),
    contentChanged: t("Somebody changed one of these lessons first, so it wasn’t updated."),
    dayPassed: t("That day has passed. Ask for a new one."),
    forbidden: t("Whoever runs training decides this one."),
    limitFull: t("Your limit on AI for this month is full."),
    media: t("Its new pictures have to be made first."),
    noPlan: t("Your company needs a plan for this."),
    notReady: t("Somebody has to say that course is ready first."),
    notSigned: t("Your passkey didn’t confirm, so nothing changed. Try again."),
    openPoints: t("That course’s documents say something it doesn’t. Decide on that first."),
    paused: t("AI is paused until your first bill is paid."),
    subscriptionNeeded: t("Your company needs a plan for this."),
    unread: t("Open everything first."),
    unwritten: t("Some of its lessons aren’t written."),
  };

  return (reason) => words[reason] ?? t("That didn’t work. Try again.");
}

/** One yes over everything on the page, by the person's own passkey, or a no with a reason. */
export function DecisionBar({
  batchId,
  company,
  isUnread,
  mayApprove,
  media,
  organizationId,
  price,
  proposalId,
  reviewed,
  state,
}: Decision) {
  const t = useExtracted();
  const router = useRouter();
  const toNotice = useNotices();
  const { change } = useChange();
  const [isBusy, startTransition] = useTransition();
  const [notice, setNotice] = useState<string | null>(null);
  const [needsPasskey, setNeedsPasskey] = useState(false);
  const [isDeclining, setIsDeclining] = useState(false);

  const settle = (answer: { reason?: string; status: string } | "notSigned" | null) => {
    if (answer === null) {
      return;
    }

    if (answer === "notSigned") {
      setNotice(toNotice(answer));
    } else if (answer.status === "applied") {
      router.push(getCompanyPath(company, "/courses"));
    } else if (answer.status === "needsPasskey") {
      setNeedsPasskey(true);
    } else {
      setNotice(toNotice(answer.reason ?? answer.status));
      router.refresh();
    }
  };

  const approve = () => {
    setNotice(null);

    startTransition(async () => {
      const { data, error } = await safeAsync(() => {
        const decision = { company, proposalId, reviewed };

        return state === "approved"
          ? resumeAction(company, proposalId)
          : decideWithPasskey({
              decide: (approval) => approveAction({ ...decision, approval }),
              start: () => approveAction(decision),
            });
      });

      settle(error ? { status: "failed" } : data);
    });
  };

  const makeMedia = () => {
    setNotice(null);

    startTransition(async () => {
      const { data } = await safeAsync(() => makeMediaAction(organizationId, batchId ?? ""));

      if (data?.status !== "started") {
        setNotice(toNotice(data?.status ?? "failed"));
      }
    });
  };

  const standing =
    (!mayApprove && toNotice("forbidden")) ||
    (media === "full" && toNotice("limitFull")) ||
    (media === "needed" && price) ||
    null;

  if (needsPasskey) {
    return (
      <BottomBar
        note={t({
          description:
            "Somebody has no passkey yet, which approving something for a company needs.",
          message: "Approving takes a passkey. Add one to your Zoonk account, then come back here.",
        })}
      >
        <BottomBarActions>
          <Button
            nativeButton={false}
            render={
              <a href={new URL("/profile", MAIN_URL).toString()} rel="noreferrer" target="_blank">
                {t("Add a passkey")}
              </a>
            }
          />
        </BottomBarActions>
      </BottomBar>
    );
  }

  return (
    <BottomBar note={notice ? <span role="alert">{notice}</span> : standing}>
      <BottomBarActions
        secondary={
          <Button disabled={isBusy} onClick={() => setIsDeclining(true)} variant="outline">
            {t({ description: "[pass-option] Turns down what an AI asks for.", message: "No" })}
          </Button>
        }
      >
        {media === "needed" ? (
          <EnterButton busy={isBusy} disabled={!mayApprove} onClick={makeMedia}>
            {t("Make its pictures")}
          </EnterButton>
        ) : (
          <EnterButton
            busy={isBusy}
            disabled={!mayApprove || isUnread || media !== null}
            onClick={approve}
          >
            {state === "approved"
              ? t({
                  description: "Goes on with something approved that stopped.",
                  message: "Go on",
                })
              : t({ description: "Says yes to what an AI asks for.", message: "Approve" })}
          </EnterButton>
        )}
      </BottomBarActions>
      {isDeclining && (
        <EditTextDialog
          action={t({
            description: "A button. Turns down what an AI asks for, with the reason just written.",
            message: "Say no",
          })}
          label={t({
            description: "A field: what an AI is told when somebody turns down what it asked for.",
            message: "Tell it why",
          })}
          maxLength={MAX_WHY}
          multiline
          onClose={() => setIsDeclining(false)}
          onSave={async (why) => {
            const declined = await declineAction(company, { proposalId, why });

            if (declined.status !== "ready") {
              change(async () => declined, { refusals: { notYours: toNotice("forbidden") } });
              return false;
            }

            router.push(getCompanyPath(company, "/courses"));
            return true;
          }}
          title={t({ description: "[pass-option] Turns down what an AI asks for.", message: "No" })}
          value=""
        />
      )}
    </BottomBar>
  );
}
