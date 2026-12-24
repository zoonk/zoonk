"use client";

import { useChange } from "@/components/use-change";
import { askForFixAction, sayStillRightAction } from "@/lib/actions/keep-right-actions";
import { getCompanyPath } from "@/lib/company-paths";
import { EditTextDialog } from "@zoonk/learn/_components/edit-text-dialog";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useMemo, useState } from "react";
import { AskForChangeSheet, MAX_CHANGE_WORDS, useAskWords } from "./ask-for-change";
import { type WritingCost } from "./writing-price";

type OfTraining = { company: string; trainingId: string };

/** For whoever keeps it and can't change it: what they write reaches somebody who can. */
function TellFixer({
  company,
  fixer,
  onClose,
  title,
  trainingId,
}: OfTraining & { fixer: string; onClose: () => void; title: string }) {
  const t = useExtracted();
  const noteId = useMemo(() => crypto.randomUUID(), []);

  return (
    <EditTextDialog
      {...useAskWords()}
      action={t("Send")}
      description={t({
        description:
          "Where somebody writes what's wrong in a course they can't change. {name} is whoever runs the company.",
        message: "{name} gets this, and can change it.",
        values: { name: fixer },
      })}
      maxLength={MAX_CHANGE_WORDS}
      multiline
      onClose={onClose}
      onSave={async (words) => {
        const { status } = await askForFixAction({ company, input: { noteId, trainingId, words } });

        if (status !== "ready") {
          throw new Error("What's wrong in a course didn't reach anybody.");
        }

        showSuccessToast(t("Sent. You’ll see the answer in Today."));
        return true;
      }}
      title={title}
      value=""
    />
  );
}

/** Its two answers: it's right, or what it should say. */
export function StillRightBar({
  company,
  cost,
  fixer,
  trainingId,
}: OfTraining & {
  /** For whoever can change it, what that costs. */
  cost: WritingCost | null;
  /** Who can, when it isn't them. */
  fixer: string | null;
}) {
  const t = useExtracted();
  const router = useRouter();
  const { change, pending } = useChange();
  const [isFixing, setIsFixing] = useState(false);
  const close = () => setIsFixing(false);

  const fix = t({
    description:
      "A button. What a course teaches isn't true anymore: opens where somebody says what it should be.",
    message: "Fix it",
  });

  return (
    <BottomBar>
      <BottomBarActions
        secondary={
          (cost || fixer) && (
            <Button onClick={() => setIsFixing(true)} variant="outline">
              {fix}
            </Button>
          )
        }
      >
        <EnterButton
          busy={pending}
          onClick={() =>
            change(() => sayStillRightAction({ company, input: { trainingId } }), {
              onReady: () => router.push(getCompanyPath(company)),
            })
          }
        >
          {t({
            description: "A button. What a course teaches is still true.",
            message: "It’s still right",
          })}
        </EnterButton>
      </BottomBarActions>
      {isFixing && cost && (
        <AskForChangeSheet
          company={company}
          cost={cost}
          onClose={close}
          opensCourse
          title={fix}
          trainingId={trainingId}
        />
      )}
      {isFixing && !cost && fixer && (
        <TellFixer
          company={company}
          fixer={fixer}
          onClose={close}
          title={fix}
          trainingId={trainingId}
        />
      )}
    </BottomBar>
  );
}
