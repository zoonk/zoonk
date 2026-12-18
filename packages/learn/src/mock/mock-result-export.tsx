"use client";

import { Button } from "@zoonk/ui/components/button";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { saveFile } from "@zoonk/utils/download";
import { safeAsync } from "@zoonk/utils/error";
import { DownloadIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useTransition } from "react";
import { useMockScreen } from "./mock-context";

/** Saves the finished mock as one file the learner can hand to their own AI tools. */
export function MockResultExport() {
  const t = useExtracted();
  const { actions } = useMockScreen();
  const [isPending, startTransition] = useTransition();

  const save = () => {
    startTransition(async () => {
      const { data: exported } = await safeAsync(() => actions.exportFile());

      if (!exported) {
        showErrorToast(t("We couldn’t prepare the download. Try again."));
        return;
      }

      saveFile(exported.file, exported.name);
    });
  };

  return (
    <Button
      aria-label={t("Export")}
      busy={isPending}
      className="shrink-0"
      onClick={save}
      size="icon-bar"
      variant="outline"
    >
      <DownloadIcon aria-hidden="true" />
    </Button>
  );
}
