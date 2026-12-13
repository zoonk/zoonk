"use client";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@zoonk/ui/components/alert-dialog";
import { safeAsync } from "@zoonk/utils/error";
import { BrainCircuitIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "../_components/list-group";

export type ConversationDeletion = {
  disabled: boolean;
  id: string;
  remove: () => Promise<boolean>;
};

export function DeleteConversation({
  conversation,
  memory,
  name,
  onClose,
}: {
  conversation: ConversationDeletion;
  memory: string;
  name: string;
  onClose: () => void;
}) {
  const t = useExtracted();
  const [state, setState] = useState<"ready" | "saving" | "failed">("ready");
  const saving = state === "saving";

  async function confirm() {
    setState("saving");
    const { data } = await safeAsync(conversation.remove);

    if (data) {
      onClose();
    } else {
      setState("failed");
    }
  }

  const memoryRow = (
    <ListGroup inert={saving}>
      <ListRowLink href={memory} onClick={onClose}>
        <ListRowIcon>
          <BrainCircuitIcon />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>{t("What {buddy} remembers", { buddy: name })}</ListRowTitle>
        </ListRowContent>
      </ListRowLink>
    </ListGroup>
  );

  return (
    <AlertDialog
      open
      onOpenChange={(open) => {
        if (!open && !saving) {
          onClose();
        }
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("Delete this conversation?")}</AlertDialogTitle>
          <AlertDialogDescription>
            {t(
              "Messages will be permanently deleted. Your progress, plan and what your buddy remembers will stay.",
            )}
          </AlertDialogDescription>
          {memoryRow}
        </AlertDialogHeader>
        {state === "failed" && (
          <p role="alert">{t("Couldn't delete the conversation. Try again.")}</p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={saving}>{t("Cancel")}</AlertDialogCancel>
          <AlertDialogAction
            busy={saving}
            disabled={conversation.disabled}
            enter="off"
            onClick={confirm}
            variant="destructive"
          >
            {t("Delete")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
