"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { ListRowButton } from "@zoonk/learn/_components/list-group";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import {
  Drawer,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
  DrawerTrigger,
} from "@zoonk/ui/components/drawer";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useRef, useState, useTransition } from "react";
import { heardInPersonAction } from "../work/work-actions";

/** For a student who read to their teacher and not to a device. */
export function HeardInPerson({
  assignmentId,
  children,
  enrollmentId,
  isDone,
  name,
}: {
  assignmentId: string;
  /** What the student's row shows. Pressing it opens this. */
  children: React.ReactNode;
  enrollmentId: string;
  isDone: boolean;
  name: string;
}) {
  const t = useExtracted();
  const router = useRouter();
  const failed = useChangeSaveFailed();
  const [open, setOpen] = useState(false);
  const key = useRef<string | null>(null);
  const [isSaving, startSaving] = useTransition();

  /** One for all the tries of a press, so one whose answer got lost isn't a second reading. */
  const getKey = () => {
    key.current ??= crypto.randomUUID();
    return key.current;
  };

  if (isDone) {
    return <div className="flex min-w-0 flex-1 items-center gap-3">{children}</div>;
  }

  const save = () =>
    startSaving(async () => {
      const { data: isSaved } = await safeAsync(() =>
        heardInPersonAction(getKey(), { assignmentId, enrollmentId }),
      );

      if (isSaved) {
        setOpen(false);
        router.refresh();
      } else {
        failed();
      }
    });

  return (
    <Drawer onOpenChange={setOpen} open={open}>
      <DrawerTrigger
        render={<ListRowButton className="min-w-0 flex-1">{children}</ListRowButton>}
      />
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{name}</DrawerTitle>
        </SheetHeader>
        <DrawerFooter>
          <EnterButton busy={isSaving} className="w-full" onClick={save} size="lg">
            {t({
              description: "[button] A student read a text to their teacher, not to a device.",
              message: "They read it to me",
            })}
          </EnterButton>
        </DrawerFooter>
      </DrawerPopup>
    </Drawer>
  );
}
