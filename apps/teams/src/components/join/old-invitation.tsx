"use client";

import { sendNewInvitationAction } from "@/lib/actions/start-actions";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { DoorPage } from "./door-page";

/** The email it was sent to gets one that works, whoever opened this. */
export function OldInvitation({ isNewer, token }: { isNewer: boolean; token: string }) {
  const t = useExtracted();
  const failed = useChangeSaveFailed();
  const [isSent, setIsSent] = useState(false);
  const [pending, startTransition] = useTransition();

  const send = () =>
    startTransition(async () => {
      const { data: sent } = await safeAsync(() => sendNewInvitationAction(token));

      if (sent) {
        setIsSent(true);
      } else {
        failed();
      }
    });

  const picture = getSticker("envelope");

  if (isSent) {
    return (
      <DoorPage
        picture={picture}
        title={t({
          description:
            "Title after somebody asked for a new invitation. It goes to the email the old one went to, within a few minutes.",
          message: "It’s on its way to your email",
        })}
      />
    );
  }

  return (
    <DoorPage
      picture={picture}
      title={
        isNewer
          ? t({
              description:
                "Title for somebody who opens an invitation that stopped working because they were sent another one.",
              message: "There’s a newer link in your email",
            })
          : t("This link ended")
      }
    >
      <EnterButton busy={pending} onClick={send} size="lg">
        {isNewer
          ? t({
              description:
                "[button] A button under “There’s a newer link in your email”: we send it once more.",
              message: "Send it again",
            })
          : t({
              description:
                "A button under “This link ended”, for somebody a company invited: we email them a new one.",
              message: "Email me a new one",
            })}
      </EnterButton>
    </DoorPage>
  );
}
