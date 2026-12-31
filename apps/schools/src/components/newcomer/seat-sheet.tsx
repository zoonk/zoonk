"use client";

import { type Newcomer } from "@zoonk/core/schools/day/newcomer";
import { FaceWall, FaceWallPerson } from "@zoonk/learn/_components/face-wall";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { safeAsync } from "@zoonk/utils/error";
import { useTransition } from "react";
import { seatNewcomerAction } from "./newcomer-actions";

/** The class, to pick who sits beside somebody new and shows them around. One tap says it. */
export function SeatSheet({
  beside,
  classmates,
  enrollmentId,
  onClose,
  title,
}: Pick<Newcomer, "beside" | "classmates"> & {
  enrollmentId: string;
  onClose: () => void;
  title: string;
}) {
  const router = useRouter();
  const failed = useChangeSaveFailed();
  const [isSaving, startSaving] = useTransition();

  const pick = (besideId: string) =>
    startSaving(async () => {
      const { data: isSaved } = await safeAsync(() =>
        seatNewcomerAction({ besideId, enrollmentId }),
      );

      if (isSaved) {
        onClose();
        router.refresh();
      } else {
        failed();
      }
    });

  return (
    <Drawer onOpenChange={(open) => !open && onClose()} open>
      <DrawerPopup opensOnField={false}>
        <SheetHeader>
          <DrawerTitle>{title}</DrawerTitle>
        </SheetHeader>
        <DrawerContent aria-busy={isSaving || undefined} className="pt-2">
          <FaceWall aria-label={title} className="justify-between">
            {classmates.map(({ enrollmentId: id, name, personId }) => (
              <FaceWallPerson
                isPicked={id === beside?.enrollmentId}
                key={id}
                label={name.short}
                open={{ onClick: () => !isSaving && pick(id) }}
                person={{ id: personId, name: name.full }}
              />
            ))}
          </FaceWall>
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}
