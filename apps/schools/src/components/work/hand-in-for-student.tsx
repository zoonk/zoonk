"use client";

import { ListRowButton } from "@zoonk/learn/_components/list-group";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
  DrawerTrigger,
} from "@zoonk/ui/components/drawer";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { AddWorkFile } from "./add-work-file";
import { useWorkFiles } from "./use-work-files";
import { handInOnPaperAction } from "./work-actions";
import { WorkTiles } from "./work-files";

/** For a student with no device: a photo of their page, or just that it's here. */
export function HandInForStudent({
  assignmentId,
  children,
  enrollmentId,
  name,
}: {
  assignmentId: string;
  /** What the student's row shows. Pressing it opens this. */
  children: React.ReactNode;
  enrollmentId: string;
  name: string;
}) {
  const t = useExtracted();
  const router = useRouter();
  const failed = useChangeSaveFailed();
  const [open, setOpen] = useState(false);
  const [isSaving, startSaving] = useTransition();

  const done = () => {
    setOpen(false);
    showSuccessToast(t("Handed in"));
    router.refresh();
  };

  const uploads = useWorkFiles({ assignmentId, enrollmentId, onAdded: done });

  const onPaper = () =>
    startSaving(async () => {
      const { data: isIn } = await safeAsync(() =>
        handInOnPaperAction({ assignmentId, enrollmentId }),
      );

      if (isIn) {
        done();
      } else {
        failed();
      }
    });

  return (
    <Drawer onOpenChange={setOpen} open={open}>
      <DrawerTrigger
        render={<ListRowButton className="min-w-0 flex-1">{children}</ListRowButton>}
      />
      <DrawerPopup opensOnField={false}>
        <SheetHeader>
          <DrawerTitle>{t("Hand in for {name}", { name })}</DrawerTitle>
        </SheetHeader>
        <DrawerContent>
          <WorkTiles className="grid-cols-1 *:aspect-video sm:grid-cols-1 lg:grid-cols-1">
            <AddWorkFile accepts={["photo"]} uploads={uploads} />
          </WorkTiles>
        </DrawerContent>
        <DrawerFooter>
          <Button
            busy={isSaving}
            className="w-full"
            disabled={uploads.pending > 0 || uploads.unsent.length > 0}
            onClick={onPaper}
            size="lg"
            variant="outline"
          >
            {t({
              description: "[button] The student gave the teacher a sheet of paper, with no photo.",
              message: "I have it on paper",
            })}
          </Button>
        </DrawerFooter>
      </DrawerPopup>
    </Drawer>
  );
}
