"use client";

import { readSheetAction } from "@/lib/read-sheet-action";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { FileButton } from "@zoonk/ui/components/file-button";
import { Spinner } from "@zoonk/ui/components/spinner";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { UploadIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useTransition } from "react";

const ACCEPT = ".csv,.tsv,.txt,.xlsx,.ods,.pdf,.docx";
const MAX_FILE = 4_000_000;

export type ReadSheet = Extract<Awaited<ReturnType<typeof readSheetAction>>, { status: "ready" }>;

/** Where a school's own curriculum comes from. The file is read once and never kept. */
export function PickSheet({
  onRead,
  schoolId,
}: {
  onRead: (read: ReadSheet, name: string) => void;
  schoolId: string;
}) {
  const t = useExtracted();
  const [pending, startTransition] = useTransition();

  function read(file: File | undefined) {
    if (!file) {
      return;
    }

    if (file.size > MAX_FILE) {
      showErrorToast(t("That file is too big. Try one under 4 MB."));
      return;
    }

    startTransition(async () => {
      const { data } = await safeAsync(() => readSheetAction(schoolId, file));

      if (data?.status === "ready") {
        onRead(data, file.name.replace(/\.[^.]+$/u, ""));
      } else {
        showErrorToast(
          data?.status === "photo"
            ? t("We can’t read a photo or a scan. Try a spreadsheet.")
            : t("We couldn’t read that file. Try a spreadsheet, saved again."),
        );
      }
    });
  }

  return (
    <>
      <p className="text-muted-foreground max-w-prose text-sm">
        {t(
          "A spreadsheet with one row for each thing students learn, and its grade. Only your school sees it.",
        )}
      </p>
      <BottomBar>
        <BottomBarActions>
          <FileButton
            accept={ACCEPT}
            disabled={pending}
            onChange={(event) => {
              read(event.target.files?.[0]);
              event.target.value = "";
            }}
            size="xl"
            variant="default"
          >
            {pending ? <Spinner aria-hidden="true" /> : <UploadIcon aria-hidden="true" />}
            {t("Choose a file")}
          </FileButton>
        </BottomBarActions>
      </BottomBar>
    </>
  );
}
