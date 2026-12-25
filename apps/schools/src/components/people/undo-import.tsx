"use client";

import { undoImportAction } from "@/lib/setup-actions";
import { type LastImport } from "@zoonk/core/schools/imports/see-import";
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
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { UndoIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { useImportChange } from "../setup/use-import-change";

/** The last list, for as long as it can be taken back. */
export function UndoImport({ last, schoolId }: { last: LastImport; schoolId: string }) {
  const t = useExtracted();
  const router = useRouter();
  const formatDate = useFormatIsoDate();
  const [isOpen, setIsOpen] = useState(false);
  const { change, pending: isUndoing } = useImportChange();
  const { importId, people, undoUntil } = last;

  const undo = () =>
    change(
      () => undoImportAction({ importId, schoolId }),
      () => {
        setIsOpen(false);
        showSuccessToast(t("Taken back"));
        router.refresh();
      },
    );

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
