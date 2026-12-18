"use client";

import { Button } from "@zoonk/ui/components/button";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { saveFile } from "@zoonk/utils/download";
import { safeAsync } from "@zoonk/utils/error";
import { DownloadIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useTransition } from "react";
import { useMockScreen } from "./mock-context";

/** The Details sheet's action: saves the finished mock as one file to read or hand to an AI tool. */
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
      busy={isPending}
      icon={<DownloadIcon aria-hidden="true" />}
      onClick={save}
      size="xl"
      variant="outline"
    >
      {t("Export")}
    </Button>
  );
}
