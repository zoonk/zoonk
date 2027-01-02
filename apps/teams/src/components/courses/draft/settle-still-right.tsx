"use client";

import { SettleCard } from "@/components/look/settle-card";
import { useChange } from "@/components/use-change";
import { askForFixAction, sayStillRightAction } from "@/lib/actions/keep-right-actions";
import { EditTextDialog } from "@zoonk/learn/_components/edit-text-dialog";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useMemo, useState } from "react";
import { AskForChangeSheet, MAX_CHANGE_WORDS, useAskWords } from "../ask-for-change";
import { type WritingCost } from "../writing-price";

function TellFixer({
  company,
  fixer,
  onClose,
  title,
  trainingId,
}: {
  company: string;
  fixer: string;
  onClose: () => void;
  title: string;
  trainingId: string;
}) {
  const t = useExtracted();
  const noteId = useMemo(() => crypto.randomUUID(), []);

  return (
    <EditTextDialog
      {...useAskWords()}
      saveLabel={t("Send")}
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

        showSuccessToast(
          t({ description: "[sent-message] A message to people was just sent.", message: "Sent" }),
        );

        return true;
      }}
      title={title}
      value=""
    />
  );
}

/** Asked of whoever keeps it right, once every so many months. */
export function SettleStillRight({
  company,
  cost,
  fixer = null,
  leadsTo,
  trainingId,
}: {
  company: string;
  /** For whoever can change it, what that costs. */
  cost: WritingCost | null;
  /** Who can, when it isn't them. */
  fixer?: string | null;
  /** Where they go once they answered, when that was all they came for. */
  leadsTo?: string;
  trainingId: string;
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
    <SettleCard
      title={t({
        description: "Asks whoever keeps a course right whether what it teaches is still true.",
        message: "Is it still right?",
      })}
    >
      {(cost || fixer) && (
        <Button disabled={pending} onClick={() => setIsFixing(true)} size="lg" variant="outline">
          {fix}
        </Button>
      )}
      <EnterButton
        busy={pending}
        onClick={() =>
          change(() => sayStillRightAction({ company, input: { trainingId } }), {
            onReady: () => leadsTo && router.push(leadsTo),
          })
        }
        size="lg"
      >
        {t({
          description: "A button. What a course teaches is still true.",
          message: "It’s still right",
        })}
      </EnterButton>
      {isFixing && cost && (
        <AskForChangeSheet
          company={company}
          cost={cost}
          onClose={close}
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
    </SettleCard>
  );
}
