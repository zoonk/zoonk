"use client";

import { sendWorkFile } from "@/lib/work/student-work-requests";
import { type ShownWorkFile } from "@zoonk/core/schools/work/hand-in-task";
import { MAX_WORK_FILE_MB, MOST_FILES } from "@zoonk/core/schools/work/work-file-names";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useRef, useState } from "react";

type Unsent = { file: File; id: string };

export type WorkUploads = {
  add: (files: readonly File[]) => void;
  discard: (id: string) => void;
  pending: number;
  unsent: Unsent[];
};

/** Send in order so the list returned by one upload never replaces a later one. */
export function useWorkFiles({
  assignmentId,
  enrollmentId,
  onAdded,
}: {
  assignmentId: string;
  enrollmentId?: string;
  onAdded: (saved: { files: ShownWorkFile[]; workId: string }) => void;
}): WorkUploads {
  const t = useExtracted();
  const [pending, setPending] = useState(0);
  const [unsent, setUnsent] = useState<Unsent[]>([]);
  const queue = useRef<Promise<void>>(Promise.resolve());

  const say = (status: string | undefined, reason?: string) => {
    if (status === "tooBig") {
      showErrorToast(
        t("That file is too big. The most is {size, number} MB.", { size: MAX_WORK_FILE_MB }),
      );
    } else if (reason === "tooManyFiles") {
      showErrorToast(t("{count, number} files is the most", { count: MOST_FILES }));
    } else if (status === "unreadable" || reason === "otherKind") {
      showErrorToast(t("That kind of file can’t be handed in"));
    } else {
      showErrorToast(t("That file didn’t get through. Try again."));
    }
  };

  const send = async (file: File) => {
    const { data: sent } = await safeAsync(() =>
      sendWorkFile({ assignmentId, enrollmentId, file }),
    );

    if (sent?.status === "ready") {
      onAdded(sent.data);
    } else {
      if (!sent) {
        const item = { file, id: crypto.randomUUID() };
        setUnsent((current) => [...current, item]);
      }

      say(sent?.status, sent?.status === "refused" ? sent.reason : undefined);
    }

    setPending((count) => count - 1);
  };

  const add = (files: readonly File[]) => {
    setPending((count) => count + files.length);

    files.forEach((file) => {
      queue.current = queue.current.then(() => send(file));
    });
  };

  const discard = (id: string) => setUnsent((current) => current.filter((item) => item.id !== id));

  return { add, discard, pending, unsent };
}
