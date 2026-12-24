"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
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

/** What families read before their children are listened to. Each sentence is true of the code. */
function useNotice(): string[] {
  const t = useExtracted();

  return [
    t("At school, your child can now read aloud to a device to practice."),
    t(
      "We never keep a recording. The sound is used for a few seconds to follow the words, and it’s gone.",
    ),
    t(
      "What stays is how many words a minute they read and which words were hard. Your child and their teachers see it.",
    ),
    t("If you’d rather your child read to a teacher, tell the school. It counts the same."),
  ];
}

/** Listening to children is turned on only from here, with the words for their families in hand. */
export function TellFamilies({
  onOpenChange,
  onTurnOn,
  open,
}: {
  onOpenChange: (open: boolean) => void;
  onTurnOn: () => void;
  open: boolean;
}) {
  const t = useExtracted();
  const notice = useNotice();

  const copy = async () => {
    const { error } = await safeAsync(() => navigator.clipboard.writeText(notice.join("\n\n")));

    if (error) {
      showErrorToast(t("Couldn’t copy it"));
    } else {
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
        <DrawerContent>
          <div className="bg-muted/60 flex flex-col gap-3 rounded-2xl p-4 text-base leading-7">
            {notice.map((words) => (
              <p key={words}>{words}</p>
            ))}
          </div>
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
            <EnterButton
              className="flex-1"
              onClick={() => {
                onOpenChange(false);
                onTurnOn();
              }}
              size="lg"
            >
              {t({ description: "[button] Turns a tool on for a school.", message: "Turn it on" })}
            </EnterButton>
          </div>
        </DrawerFooter>
      </DrawerPopup>
    </Drawer>
  );
}
