"use client";

import { changeOwnWork } from "@/lib/work/student-work-requests";
import { type HandIn } from "@zoonk/core/schools/work/see-hand-in";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useTransition } from "react";
import { type useDraft } from "./use-draft";

/** What's pressed about the whole of it: in to the teacher, back out again, and one file less. */
export function useHandIn({
  assignmentId,
  draft,
  onChange,
  onOpened,
  task: { accepts, workId },
}: {
  assignmentId: string;
  draft: ReturnType<typeof useDraft>;
  onChange: (now: Partial<HandIn>) => void;
  /** It's theirs to change again. */
  onOpened: () => void;
  task: HandIn;
}) {
  const t = useExtracted();
  const failed = useChangeSaveFailed();
  const [isSending, startSending] = useTransition();

  const remove = (name: string) =>
    startSending(async () => {
      const { data: answer } = await safeAsync(() =>
        changeOwnWork("removeWorkFile", { assignmentId, name }),
      );

      if (answer?.status === "ready") {
        onChange({ files: answer.data.files });
      } else {
        failed();
      }
    });

  const handIn = () =>
    startSending(async () => {
      const { data: done } = await safeAsync(() =>
        draft.handIn({ asksText: accepts.includes("text") }),
      );

      if (done?.status === "handedIn") {
        onChange({ state: "handedIn", text: done.text, workId: done.workId });
      } else if (done?.status !== "shown") {
        failed();
      }
    });

  const takeBack = () =>
    startSending(async () => {
      const { data: answer } = await safeAsync(() =>
        changeOwnWork("takeBackHandIn", { workId: workId ?? "" }),
      );

      if (answer?.status === "ready") {
        onOpened();
        onChange({ state: "open" });
        // Words typed here that never got there, since another device handed it in first.
        void draft.save();
      } else if (answer?.status === "refused") {
        showErrorToast(
          t({
            description:
              "A student tried to take back work their teacher read, or that the school has to keep.",
            message: "This has to stay as you handed it in",
          }),
        );
      } else {
        failed();
      }
    });

  return { handIn, isSending, remove, takeBack };
}
