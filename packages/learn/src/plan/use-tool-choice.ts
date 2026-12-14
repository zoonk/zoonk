"use client";

import { safeAsync } from "@zoonk/utils/error";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { useState, useTransition } from "react";
import { useChangeSaveFailed } from "../_components/save-error";
import { useStillMounted } from "../_utils/use-still-mounted";
import { type ContentWriting } from "../generation/writing-wait";
import { type PlanActions, usePlanScreen } from "./plan-context";
import { useReportEditorChange } from "./plan-editor-change-context";

type ToolChoiceInput = Parameters<PlanActions["chooseTools"]>[0];

type PendingChoice = { generationId: string; input: ToolChoiceInput; onDone?: () => void };

/**
 * A setup lesson nobody has needed yet is written first; the same choice is sent again once it
 * is, and asking again after that fails rather than waiting forever.
 */
export function useToolChoice() {
  const { actions } = usePlanScreen();
  const editor = useReportEditorChange();
  const [isPending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);
  const saveFailed = useChangeSaveFailed();
  const [pending, setPending] = useState<PendingChoice | null>(null);
  const isMounted = useStillMounted();

  const send = ({
    afterWrite,
    input,
    onDone,
  }: {
    afterWrite: boolean;
    input: ToolChoiceInput;
    onDone?: () => void;
  }) => {
    setFailed(false);

    startTransition(async () => {
      const { data } = await safeAsync(() => untilNavigation(actions.chooseTools(input)));

      if (data === LEFT) {
        return;
      }

      if (data && "generationId" in data && !afterWrite) {
        setPending({ generationId: data.generationId, input, onDone });
        return;
      }

      setPending(null);

      if (!data || !("change" in data)) {
        setFailed(true);
        saveFailed();
        return;
      }

      startTransition(() => {
        if (data.change) {
          editor.report(data.change);
        }

        if (isMounted()) {
          onDone?.();
        }
      });
    });
  };

  const writing: ContentWriting | null = pending
    ? {
        generationId: pending.generationId,
        onReady: () => send({ ...pending, afterWrite: true }),
        restart: async () => {
          send({ ...pending, afterWrite: false });
        },
      }
    : null;

  return {
    choose: (input: ToolChoiceInput, onDone?: () => void) =>
      send({ afterWrite: false, input, onDone }),
    failed,
    isPending,
    writing,
  };
}
