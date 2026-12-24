"use client";

import { openPartAction } from "@/lib/actions/proposal-actions";
import {
  ListRowButton,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { StatusMark } from "@zoonk/learn/_components/status-mark";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useState } from "react";

/** One lesson, change or conversation of what an AI made. Nobody can approve what they didn't open. */
export function PartRow({
  children,
  company,
  detail,
  isOpened,
  partId,
  proposalId,
  title,
}: {
  /** Everything in it. */
  children: React.ReactNode;
  company: string;
  detail?: string;
  isOpened: boolean;
  partId: string;
  proposalId: string;
  title: string;
}) {
  const t = useExtracted();
  const [isOpen, setIsOpen] = useState(false);
  const [wasOpened, setWasOpened] = useState(isOpened);

  const open = () => {
    setIsOpen(true);

    if (!wasOpened) {
      void safeAsync(() => openPartAction(company, { partId, proposalId })).then(({ data }) => {
        setWasOpened(data?.status === "ready");
      });
    }
  };

  return (
    <>
      <ListRowButton onClick={open}>
        <ListRowLeading>
          <StatusMark
            label={
              wasOpened
                ? t({ description: "Somebody opened this.", message: "Read" })
                : t("To read")
            }
            status={wasOpened ? "done" : "next"}
          />
        </ListRowLeading>
        <ListRowContent>
          <ListRowTitle>{title}</ListRowTitle>
        </ListRowContent>
        {detail && <ListRowTrailing>{detail}</ListRowTrailing>}
      </ListRowButton>
      <Drawer onOpenChange={setIsOpen} open={isOpen}>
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
