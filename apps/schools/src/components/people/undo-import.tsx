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
import { useExtracted } from "next-intl";
import { useImportChange } from "../setup/use-import-change";

/** Takes the last list back, for as long as it can be. Asked for from the menu it was added with. */
export function UndoImport({
  last: { importId, people, undoUntil },
  onClose,
  open,
  schoolId,
}: {
  last: LastImport;
  onClose: () => void;
  open: boolean;
  schoolId: string;
}) {
  const t = useExtracted();
  const router = useRouter();
  const formatDate = useFormatIsoDate();
  const { change, pending: isUndoing } = useImportChange();

  const undo = () =>
    change(
      () => undoImportAction({ importId, schoolId }),
      () => {
        onClose();
        showSuccessToast(t("Taken back"));
        router.refresh();
      },
    );

  return (
    <Drawer onOpenChange={(next) => !next && onClose()} open={open}>
      <DrawerPopup>
        <DrawerHeader closeLabel={t("Close")}>
          <DrawerTitle>
            {t(
              "{count, plural, one {Take back the list with # person?} other {Take back the list with # people?}}",
              { count: people },
            )}
          </DrawerTitle>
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
  );
}
