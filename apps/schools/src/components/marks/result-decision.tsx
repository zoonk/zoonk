"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { KindPicture } from "@/components/look/picture";
import {
  closeClassYearAction,
  closeTermAction,
  shareTermAction,
  shareYearAction,
  takeBackTermAction,
  takeBackYearAction,
} from "@/lib/marks-actions";
import { useChange } from "@/lib/use-change";
import { type SeenGrades } from "@zoonk/core/schools/marks/see-grades";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { useShownNote } from "./use-shown-note";

type Scope = { classId: string } | { classSubjectId: string; termKey: string };
type When = SeenGrades["nextSharing"];

function useResultChange(cancel: () => void) {
  const router = useRouter();
  const t = useExtracted();

  const refresh = () => {
    cancel();
    router.refresh();
  };

  return useChange(
    {
      alreadySeen: t("Students can already see it."),
      changedMeanwhile: t("The time changed. Check the new time before sharing."),
      missing: t("Some grades, comments or attendance are still missing."),
      notClosed: t("Close it first."),
      notYet: t("This opens in the last week."),
      testOpen: t("Somebody is still taking a test."),
      toDecide: t("Some students still need a decision."),
    },
    {
      onRefused: {
        alreadySeen: refresh,
        changedMeanwhile: refresh,
        missing: refresh,
        notClosed: refresh,
        testOpen: refresh,
      },
    },
  );
}

export function ResultDecision({
  enterGrades,
  sharesWithFamilies,
  closeLabel,
  closed,
  scope,
  shown,
  subject,
  nextSharing,
  timeZone,
}: {
  enterGrades?: React.ReactNode;
  sharesWithFamilies: boolean;
  closeLabel: string;
  closed: boolean;
  scope: Scope;
  shown: SeenGrades["terms"][number]["shown"];
  subject: string;
  nextSharing: When;
  timeZone: string;
}) {
  const t = useExtracted();
  const sayShown = useShownNote(timeZone, sharesWithFamilies);
  const [review, setReview] = useState<"close" | When | null>(null);
  const cancel = () => setReview(null);

  const { change, pending } = useResultChange(cancel);

  if (shown && closed) {
    return (
      <BottomBar note={sayShown(shown)}>
        {!shown.isOut && (
          <Button
            busy={pending}
            size="xl"
            variant="outline"
            onClick={() =>
              change(() =>
                "classId" in scope ? takeBackYearAction(scope) : takeBackTermAction(scope),
              )
            }
          >
            {t({
              description: "Stops results from coming out at the hour they were going to.",
              message: "Don’t share yet",
            })}
          </Button>
        )}
      </BottomBar>
    );
  }

  const shareLabel = t("Share results");
  const confirmLabel = enterGrades ? t("Close without grades") : closeLabel;

  const confirm = () => {
    if (review === "close") {
      if ("classId" in scope) {
        change(() => closeClassYearAction(scope), { onDone: cancel });
      } else {
        change(() => closeTermAction(scope), { onDone: cancel });
      }
    } else if (review) {
      const expectedTime = review.studentSeesAt;

      if ("classId" in scope) {
        change(() => shareYearAction({ ...scope, expectedTime }), { onDone: cancel });
      } else {
        change(() => shareTermAction({ ...scope, expectedTime }), { onDone: cancel });
      }
    }
  };

  return (
    <BottomBar>
      {enterGrades ? (
        <BottomBarActions
          secondary={
            <Button
              aria-haspopup="dialog"
              size="xl"
              variant="outline"
              onClick={() => setReview("close")}
            >
              {confirmLabel}
            </Button>
          }
        >
          {enterGrades}
        </BottomBarActions>
      ) : (
        <EnterButton
          aria-haspopup="dialog"
          onClick={() => setReview(closed ? nextSharing : "close")}
        >
          {closed ? shareLabel : closeLabel}
        </EnterButton>
      )}
      {review && (
        <FormSheet
          busy={pending}
          title={review === "close" ? closeLabel : t("Share these grades?")}
          action={review === "close" ? confirmLabel : shareLabel}
          beside={
            <Button type="button" variant="outline" size="lg" disabled={pending} onClick={cancel}>
              {t("Cancel")}
            </Button>
          }
          onClose={cancel}
          onSubmit={confirm}
        >
          <KindPicture
            kind={review === "close" ? "records" : "message"}
            className="mx-auto size-20"
          />
          <p className="text-lg font-semibold">{subject}</p>
          {review === "close" ? (
            <>
              {enterGrades && (
                <p className="font-medium">{t("There are no grades for this subject yet.")}</p>
              )}
              <p>{t("Only a school leader can change closed grades. Nothing is shared yet.")}</p>
            </>
          ) : (
            <>
              <p>{sayShown(review)}</p>
              <p className="text-muted-foreground text-sm">
                {t("You can stop this until students see it.")}
              </p>
            </>
          )}
        </FormSheet>
      )}
    </BottomBar>
  );
}
