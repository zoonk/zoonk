"use client";

import { tellAboutReadingAction } from "@/lib/message-actions";
import { useChange } from "@/lib/use-change";
import { getReadingNotice } from "@zoonk/core/schools/messages/family-words/reading-notice";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { useFormatMomentDate } from "@zoonk/learn/_utils/iso-date";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
  DrawerTrigger,
} from "@zoonk/ui/components/drawer";
import { showErrorToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { CopyIcon, MessageSquareTextIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";

/**
 * What a device that listens to children does, for their families: sent as a message, each in their own
 * language, or copied for however else the school writes to them.
 */
export function TellFamilies({
  maySend,
  schoolId,
  toldAt,
}: {
  /** False where this person writes to no families, and copying is the way. */
  maySend: boolean;
  schoolId: string;
  /** When this was sent to them. */
  toldAt: string | null;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const formatDay = useFormatMomentDate();
  const notice = getReadingNotice(locale);
  const [isOpen, setIsOpen] = useState(false);

  const { change, pending } = useChange({
    nobodyToTell: t("No family gets messages here yet. Copy it and send it your way."),
  });

  const sent = toldAt && t("Sent {day}", { day: formatDay(toldAt) });

  const title = t({
    description: "A row, and the sheet it opens: a short notice for a school to send to families.",
    message: "Tell families",
  });

  const send = () =>
    change(() => tellAboutReadingAction({ schoolId }), { onDone: () => setIsOpen(false) });

  const copy = async () => {
    const { error } = await safeAsync(() => navigator.clipboard.writeText(notice.join("\n\n")));

    if (error) {
      showErrorToast(t("Couldn’t copy it"));
    } else {
      showSuccessToast(t("Copied"));
    }
  };

  return (
    <Drawer onOpenChange={setIsOpen} open={isOpen}>
      <DrawerTrigger render={<ListRowButton />}>
        <ListRowIcon>
          <MessageSquareTextIcon />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>{title}</ListRowTitle>
          {sent && <ListRowDescription>{sent}</ListRowDescription>}
        </ListRowContent>
      </DrawerTrigger>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{title}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-4">
          <div className="bg-muted/60 flex flex-col gap-3 rounded-2xl p-4 text-base leading-7">
            {notice.map((words) => (
              <p key={words}>{words}</p>
            ))}
          </div>
          {sent && (
            <p className="flex items-center gap-2 text-sm">
              <DoneMark />
              {sent}
            </p>
          )}
        </DrawerContent>
        <DrawerFooter>
          <div className="flex w-full gap-2">
            <Button
              className="flex-1"
              icon={<CopyIcon aria-hidden="true" />}
              onClick={() => void copy()}
              size="lg"
              variant="outline"
            >
              {t("Copy")}
            </Button>
            {maySend && !toldAt && (
              <EnterButton busy={pending} className="flex-1" onClick={send} size="lg">
                {t("Send it to families")}
              </EnterButton>
            )}
          </div>
        </DrawerFooter>
      </DrawerPopup>
    </Drawer>
  );
}
