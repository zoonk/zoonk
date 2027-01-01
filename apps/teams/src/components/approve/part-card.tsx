"use client";

import { openPartAction } from "@/lib/actions/proposal-actions";
import { PictureCard } from "@zoonk/learn/_components/picture-card";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { safeAsync } from "@zoonk/utils/error";
import { useEffect, useEffectEvent, useState } from "react";
import { useReadingParts } from "./reading-parts";

/** One thing to read before a yes, with its check once it's opened: nobody can approve what they didn't open. */
export function PartCard({
  art,
  children,
  company,
  detail,
  ground,
  isOpened,
  partId,
  picture,
  proposalId,
  title,
}: Pick<React.ComponentProps<typeof PictureCard>, "art" | "ground" | "picture"> & {
  children: React.ReactNode;
  company: string;
  detail?: string;
  isOpened: boolean;
  partId: string;
  proposalId: string;
  title: string;
}) {
  const { openId, setOpenId } = useReadingParts();
  const isOpen = openId === partId;
  const [wasOpened, setWasOpened] = useState(isOpened);

  const noteOpened = useEffectEvent(() => {
    if (!wasOpened) {
      void safeAsync(() => openPartAction(company, { partId, proposalId })).then(({ data }) => {
        setWasOpened(data?.status === "ready");
      });
    }
  });

  // The button under the page opens it too.
  useEffect(() => {
    if (isOpen) {
      noteOpened();
    }
  }, [isOpen]);

  return (
    <>
      <PictureCard
        art={art}
        ground={ground}
        open={{ onClick: () => setOpenId(partId) }}
        picture={picture}
        state={wasOpened ? "done" : "ready"}
        title={title}
      >
        {detail}
      </PictureCard>
      <Drawer onOpenChange={(next) => setOpenId(next ? partId : null)} open={isOpen}>
        <DrawerPopup className="h-[90dvh]">
          <SheetHeader>
            <DrawerTitle>{title}</DrawerTitle>
          </SheetHeader>
          <DrawerContent className="pt-2 pb-8">{children}</DrawerContent>
        </DrawerPopup>
      </Drawer>
    </>
  );
}
