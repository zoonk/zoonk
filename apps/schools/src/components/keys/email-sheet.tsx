"use client";

import { emailClassAction } from "@/lib/keys-actions";
import { useChange } from "@/lib/use-change";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { SCHOOLS_URL } from "@zoonk/utils/url";
import { useExtracted } from "next-intl";

/** As somebody types it, or writes it on a board. */
const EMAIL_ADDRESS = `${new URL(SCHOOLS_URL).host}/email`;

/** Where whoever has an email of their own logs in, and a press that writes them the address. */
export function EmailSheet({
  addsEmails,
  classId,
  onClose,
  withEmail,
}: {
  addsEmails: boolean;
  classId: string;
  onClose: () => void;
  withEmail: number;
}) {
  const t = useExtracted();
  const { change, pending } = useChange({ justSent: t("They got it a few minutes ago.") });

  const send = () =>
    change(() => emailClassAction({ classId }), {
      onDone: ({ students }) => {
        showSuccessToast(
          t("{count, plural, one {Sent to # student} other {Sent to # students}}", {
            count: students,
          }),
        );

        onClose();
      },
    });

  return (
    <Drawer onOpenChange={(open) => !open && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{t("With their own email")}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-2 pt-2">
          <p className="font-mono text-xl font-semibold wrap-anywhere">{EMAIL_ADDRESS}</p>
          {withEmail === 0 && (
            <p className="text-muted-foreground">
              {addsEmails
                ? t({
                    description:
                      "To a teacher, when no student of a class has an email of their own written down.",
                    message: "Add a student’s email on their page",
                  })
                : t({
                    description:
                      "To a teacher who can't write a student's email, when no student of a class has one written down.",
                    message: "Ask the office to add a student’s email",
                  })}
            </p>
          )}
        </DrawerContent>
        {withEmail > 0 && (
          <DrawerFooter>
            <Button busy={pending} className="w-full" onClick={send} size="lg" variant="outline">
              {t({
                description:
                  "[button] Emails the login address to the students of a class who have an email.",
                message:
                  "{count, plural, one {Send it to # student} other {Send it to # students}}",
                values: { count: withEmail },
              })}
            </Button>
          </DrawerFooter>
        )}
      </DrawerPopup>
    </Drawer>
  );
}
