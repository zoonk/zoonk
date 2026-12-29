"use client";

import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { type GenerationRun } from "@zoonk/learn/generation/generation-run";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { httpStatus } from "@zoonk/utils/http-status";
import { getString } from "@zoonk/utils/json";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useState, useTransition } from "react";
import { postFromBrowser } from "../../lib/api/browser-api";
import { useWorkflowRun } from "../../lib/workflow/use-workflow-run";
import { useOwnPage } from "./own-page-context";
import { showPageAgainAction } from "./show-page-again-action";

export const CV_TYPES =
  ".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/** A refused start, or the run that reads the file. */
type Started = { generationId: string } | { problem: "failed" | "limited" };

async function startImport(file: File): Promise<Started> {
  const { data: pathname } = await safeAsync(async () => {
    const { uploadForPage } = await import("../../lib/goals/goal-uploads");
    return uploadForPage(file);
  });

  if (!pathname) {
    return { problem: "failed" };
  }

  const response = await postFromBrowser({ body: { pathname }, path: "/v1/me/page/imports" });

  if (response?.status === httpStatus.tooManyRequests) {
    return { problem: "limited" };
  }

  const { data } = await safeAsync<unknown>(async () => (response?.ok ? response.json() : null));
  const generationId = getString(data, "generationId");
  return generationId ? { generationId } : { problem: "failed" };
}

export type CvImport = {
  /** What was chosen on this visit. Whoever comes back later sees only that it's being read. */
  fileName: string | null;
  isReading: boolean;
  isUploading: boolean;
  read: (file: File) => void;
  run: GenerationRun;
};

function useProblemWords() {
  const t = useExtracted();

  return {
    empty: t({
      description: "When a file somebody gave as their CV had no job, school or skill in it.",
      message: "We couldn’t find your jobs in that file. Try another one, or add them here.",
    }),
    failed: t({
      description:
        "When something went wrong while reading the CV somebody gave. “Here” is their own page.",
      message: "We couldn’t read your CV. Try again, or add your jobs here.",
    }),
    limited: t({
      description: "When somebody gave too many CVs to read today.",
      message: "That’s a lot of files for one day. Try again tomorrow.",
    }),
  };
}

/** From the chosen file to the filled page. Leaving and coming back finds the reading going on. */
export function useCvImport(): CvImport {
  const problems = useProblemWords();
  const readFailed = useChangeSaveFailed(problems.failed);
  const { page } = useOwnPage();
  const [fileName, setFileName] = useState<string | null>(null);
  const [started, setStarted] = useState<string | null>(null);
  const [ended, setEnded] = useState<string | null>(null);
  const [isUploading, startUploading] = useTransition();
  const [, startRefreshing] = useTransition();
  const following = started ?? page.cvGenerationId;
  const generationId = following === ended ? null : following;

  /** The page keeps the wait on screen until what was read is drawn under it. */
  const finish = (id: string) =>
    startRefreshing(async () => {
      await safeAsync(() => showPageAgainAction());

      startRefreshing(() => {
        setEnded(id);
        setStarted(null);
        setFileName(null);
      });
    });

  const run = useWorkflowRun({
    generationId,
    kind: "cvImport",
    onReady: () => generationId && finish(generationId),
    restart: async () => null,
  });

  const stop = useEffectEvent(() => {
    if (!generationId) {
      return;
    }

    finish(generationId);

    if (run.failureReason === "contentValidationFailed") {
      showErrorToast(problems.empty);
    } else {
      readFailed();
    }
  });

  const isStopped = generationId !== null && run.failure === "generation";

  useEffect(() => {
    if (isStopped) {
      stop();
    }
  }, [isStopped]);

  const read = (file: File) => {
    setFileName(file.name);

    startUploading(async () => {
      const { data } = await safeAsync(() => startImport(file));
      const result: Started = data ?? { problem: "failed" };

      startUploading(() => {
        if ("generationId" in result) {
          setStarted(result.generationId);
          return;
        }

        setFileName(null);

        if (result.problem === "failed") {
          readFailed();
        } else {
          showErrorToast(problems.limited);
        }
      });
    });
  };

  return { fileName, isReading: generationId !== null && !isStopped, isUploading, read, run };
}
