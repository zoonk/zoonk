"use client";

import { emailClassAction, openClassCodeAction } from "@/lib/keys-actions";
import { useChange } from "@/lib/use-change";
import { showCode } from "@zoonk/core/schools/keys/key-code";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { PictureCard, PictureCards } from "@zoonk/learn/_components/picture-card";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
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
import { useState } from "react";
import { getKindPicture } from "../look/kind-stickers";
import { ON_COVER_CLASS, SchoolCover } from "../look/school-cover";

/** As somebody types it, or writes it on a board. */
const EMAIL_ADDRESS = `${new URL(SCHOOLS_URL).host}/email`;

/** Where whoever has an email of their own logs in, and a press that writes them the address. */
function EmailSheet({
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

/** The two ways into a class: its code, for the board, and each one's own email. Both are always here. */
export function WaysIn({
  addsEmails,
  classId,
  code,
  letsBackIn,
  students,
  withEmail,
}: {
  /** They write a student's email themselves, on the student's page. */
  addsEmails: boolean;
  classId: string;
  code: string | null;
  /** Several can't get in, which is what somebody guessing does, and a new code ends it for all of them. */
  letsBackIn: boolean;
  students: number;
  /** How many have an email of their own. */
  withEmail: number;
}) {
  const t = useExtracted();
  const router = useRouter();
  const { change, pending } = useChange();
  const [isEmailOpen, setIsEmailOpen] = useState(false);

  const openCode = (isNew: boolean) =>
    change(() => openClassCodeAction({ classId, isNew }), { onDone: () => router.refresh() });

  return (
    <CoverShelf>
      {code ? (
        <SchoolCover
          actions={
            letsBackIn && (
              <Button
                busy={pending}
                className={ON_COVER_CLASS}
                onClick={() => openCode(true)}
                size="lg"
                variant="outline"
              >
                {t("New code, and let everyone in")}
              </Button>
            )
          }
          line={t("Write this on the board")}
          picture={getKindPicture("loginCode")}
          title={
            <span className="@container flex flex-wrap items-center justify-between gap-x-3 gap-y-1 @min-[32rem]/cover:justify-start @min-[32rem]/cover:gap-x-6">
              <span className="font-mono text-[clamp(2rem,13cqw,3.75rem)] leading-none tracking-wide whitespace-nowrap">
                {showCode(code)}
              </span>
              {!letsBackIn && (
                <Button busy={pending} onClick={() => openCode(true)} size="sm" variant="ghost">
                  {t("New code")}
                </Button>
              )}
            </span>
          }
        />
      ) : (
        <SchoolCover
          actions={
            <EnterButton busy={pending} onClick={() => openCode(false)} size="lg">
              {t({
                description: "[button] Makes the code a class logs in with.",
                message: "Make the code",
              })}
            </EnterButton>
          }
          picture={getKindPicture("loginCode")}
          title={t({
            description: "Over the button that makes the code a class logs in with.",
            message: "A code for the board",
          })}
        />
      )}
      <PictureCards beside={1} fill>
        <PictureCard
          open={{ onClick: () => setIsEmailOpen(true) }}
          picture={getKindPicture("message")}
          title={t("With their own email")}
        >
          {t({
            description: "How many students have an email of their own, of how many in the class.",
            message: "{count, number} of {of, number}",
            values: { count: withEmail, of: students },
          })}
        </PictureCard>
      </PictureCards>
      {isEmailOpen && (
        <EmailSheet
          addsEmails={addsEmails}
          classId={classId}
          onClose={() => setIsEmailOpen(false)}
          withEmail={withEmail}
        />
      )}
    </CoverShelf>
  );
}
