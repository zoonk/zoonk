"use client";

import { Button } from "@zoonk/ui/components/button";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { LEFT, untilNavigation } from "@zoonk/ui/lib/page-visit";
import { downloadFile } from "@zoonk/utils/download";
import { safeAsync } from "@zoonk/utils/error";
import { DownloadIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useTransition } from "react";
import { SettingRow } from "./setting-rows";

/**
 * A settings row that downloads the learner's own data as one JSON file. A failure is said in a
 * toast, so the rows under it stay where they are.
 */
export function DownloadRow({
  fileName,
  label,
  load,
}: {
  fileName: string;
  label: string;
  load: () => Promise<unknown>;
}) {
  const t = useExtracted();
  const [isPending, startTransition] = useTransition();

  const action = t("Download");

  const download = () => {
    startTransition(async () => {
      const { data } = await safeAsync(() => untilNavigation(load()));

      if (data === LEFT) {
        return;
      }

      if (!data) {
        showErrorToast(t("We couldn't prepare the download. Try again."));
        return;
      }

      downloadFile(JSON.stringify(data, null, 2), fileName, "application/json");
    });
  };

  return (
    <SettingRow label={label}>
      <Button
        aria-label={[action, label].join(", ")}
        busy={isPending}
        icon={<DownloadIcon aria-hidden="true" />}
        size="lg"
        onClick={download}
        variant="outline"
      >
        {action}
      </Button>
    </SettingRow>
  );
}
