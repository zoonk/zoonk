"use client";

import { tellAboutReadingAction } from "@/lib/message-actions";
import { useChange } from "@/lib/use-change";
import { getReadingNotice } from "@zoonk/core/schools/messages/family-words/reading-notice";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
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
} from "@zoonk/ui/components/drawer";
import { showErrorToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { CopyIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";

/**
 * Listening to children is turned on only from here, once their families were told: by a message, each in their
 * own language, or with the words copied for however else the school writes to them.
 */
export function TellFamilies({
  maySend,
  onOpenChange,
  onTurnOn,
  open,
  schoolId,
  toldAt,
}: {
  /** False where this person writes to no families, and copying is the way. */
  maySend: boolean;
  onOpenChange: (open: boolean) => void;
  onTurnOn: () => void;
  open: boolean;
  schoolId: string;
  /** When this was last sent to them. */
  toldAt: string | null;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const formatDay = useFormatMomentDate();
  const notice = getReadingNotice(locale);
  const [isCopied, setIsCopied] = useState(false);

  const { change, pending } = useChange({
    nobodyToTell: t("No family gets messages here yet. Copy it and send it your way."),
  });

  const isTold = toldAt !== null || isCopied;

  const send = () =>
    change(() => tellAboutReadingAction({ schoolId }), {
      onDone: ({ people }) =>
        showSuccessToast(
          t("{count, plural, one {Sent to # adult} other {Sent to # adults}}", { count: people }),
        ),
    });

  const copy = async () => {
    const { error } = await safeAsync(() => navigator.clipboard.writeText(notice.join("\n\n")));

    if (error) {
      showErrorToast(t("Couldn’t copy it"));
    } else {
      setIsCopied(true);
      showSuccessToast(t("Copied"));
    }
  };

  return (
    <Drawer onOpenChange={onOpenChange} open={open}>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>
            {t({
              description: "Over a short notice for a school to send to its students' families.",
              message: "Tell families first",
            })}
          </DrawerTitle>
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-4">
          <div className="bg-muted/60 flex flex-col gap-3 rounded-2xl p-4 text-base leading-7">
            {notice.map((words) => (
              <p key={words}>{words}</p>
            ))}
          </div>
          {toldAt && (
            <p className="flex items-center gap-2 text-sm">
              <DoneMark />
              {t("Sent {day}", { day: formatDay(toldAt) })}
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
            {isTold || !maySend ? (
              <EnterButton
                className="flex-1"
                disabled={!isTold}
                onClick={() => {
                  onOpenChange(false);
                  onTurnOn();
                }}
                size="lg"
              >
                {t({
                  description: "[button] Turns a tool on for a school.",
                  message: "Turn it on",
                })}
              </EnterButton>
            ) : (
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
