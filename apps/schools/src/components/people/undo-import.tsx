"use client";

import { undoImportAction } from "@/lib/setup-actions";
import { type LastImport } from "@zoonk/core/schools/imports/see-import";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { showErrorToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { UndoIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { useSecondStep } from "../second-step/second-step-provider";

/** The last list, for as long as it can be taken back. */
export function UndoImport({ last, schoolId }: { last: LastImport; schoolId: string }) {
  const t = useExtracted();
  const router = useRouter();
  const formatDate = useFormatIsoDate();
  const onFailed = useChangeSaveFailed();
  const withSecondStep = useSecondStep();
  const [isOpen, setIsOpen] = useState(false);
  const [isUndoing, startTransition] = useTransition();
  const { importId, people, undoUntil } = last;

  function undo() {
    startTransition(async () => {
      const { data } = await safeAsync(() =>
        withSecondStep(() => undoImportAction({ importId, schoolId })),
      );

      if (data?.status === "ready") {
        setIsOpen(false);
        showSuccessToast(t("Taken back"));
        router.refresh();
      } else if (data?.status === "refused" && data.reason === "yearClosed") {
        showErrorToast(t("That school year is closed."));
      } else if (data?.status !== "secondStepNeeded") {
        onFailed();
      }
    });
  }

  return (
    <>
      <p className="text-muted-foreground flex flex-wrap items-center gap-x-2 text-sm">
        {t("{count, plural, one {# person} other {# people}} from your last list", {
          count: people,
        })}
        <Button
          icon={<UndoIcon aria-hidden="true" />}
          onClick={() => setIsOpen(true)}
          size="sm"
          variant="ghost"
        >
          {t("Undo")}
        </Button>
      </p>
      <Drawer onOpenChange={setIsOpen} open={isOpen}>
        <DrawerPopup>
          <DrawerHeader closeLabel={t("Close")}>
            <DrawerTitle>{t("Take the whole list back?")}</DrawerTitle>
          </DrawerHeader>
          <DrawerContent>
            <p className="text-sm">
              {t(
                "Everyone it added goes, except those someone has written about since. You can do this until {date}.",
                { date: formatDate(undoUntil.slice(0, "YYYY-MM-DD".length), "sentence") },
              )}
            </p>
          </DrawerContent>
          <DrawerFooter>
            <DrawerClose render={<Button size="lg" variant="outline" />}>{t("Cancel")}</DrawerClose>
            <Button busy={isUndoing} onClick={undo} size="lg" variant="destructive">
              {t("Take it back")}
            </Button>
          </DrawerFooter>
        </DrawerPopup>
      </Drawer>
    </>
  );
}
