"use client";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { useChange } from "@/components/use-change";
import {
  hideNamesAction,
  letAiProposeAction,
  showNamesAction,
} from "@/lib/actions/proposal-actions";
import { type seeOwnAi } from "@zoonk/core/teams/ai/own-ai";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { SwitchSettingRow } from "@zoonk/learn/_components/setting-rows";
import { decideWithPasskey } from "@zoonk/review/decide-with-passkey";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { BookPlusIcon, UserRoundIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { type z } from "zod";
import { ConnectOwnAi } from "./connect-own-ai";

type OwnAi = z.output<typeof seeOwnAi.output>;

function SuggestSwitch({
  ai: { canChange, proposes },
  company,
}: {
  ai: Pick<OwnAi, "canChange" | "proposes">;
  company: string;
}) {
  const t = useExtracted();
  const { change, pending } = useChange();

  return (
    <SwitchSettingRow
      checked={proposes}
      disabled={!canChange || pending}
      leading={<BookPlusIcon aria-hidden="true" />}
      label={t({
        description:
          "A switch: a company's own AI, such as Claude, may suggest courses and who gets them.",
        message: "It can suggest courses",
      })}
      onCheckedChange={(allowed) => change(() => letAiProposeAction(company, { allowed }))}
    />
  );
}

/** Letting it see names takes an owner's passkey, and hiding them nothing. */
function NamesSwitch({
  ai: { canAllowNames, seesNames },
  company,
}: {
  ai: Pick<OwnAi, "canAllowNames" | "seesNames">;
  company: string;
}) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const [isSigning, startSigning] = useTransition();
  const [isAsking, setIsAsking] = useState(false);

  const showNames = () =>
    startSigning(async () => {
      const { data } = await safeAsync(() =>
        decideWithPasskey({
          decide: (approval) => showNamesAction(company, approval),
          start: () => showNamesAction(company),
        }),
      );

      if (data === null) {
        return;
      }

      if (data === "notSigned" || data === undefined || data.status !== "shown") {
        showErrorToast(
          data !== undefined && data !== "notSigned" && data.status === "needsPasskey"
            ? t("This takes a passkey. Add one to your Zoonk account first.")
            : t("Your passkey didn’t confirm, so nothing changed. Try again."),
        );
      }
    });

  const label = t({
    description: "A switch: a company's own AI, such as Claude, is told who somebody is.",
    message: "It can see people’s names",
  });

  return (
    <>
      <SwitchSettingRow
        checked={seesNames}
        disabled={!canAllowNames || pending || isSigning}
        label={label}
        leading={<UserRoundIcon aria-hidden="true" />}
        onCheckedChange={(allowed) =>
          allowed ? setIsAsking(true) : change(() => hideNamesAction(company))
        }
      />
      {isAsking && (
        <ConfirmDialog
          action={t({
            description: "A button. Lets a company's own AI see its people's names.",
            message: "Show the names",
          })}
          busy={false}
          description={t("The names reach whoever makes that AI.")}
          onClose={() => setIsAsking(false)}
          onConfirm={() => {
            setIsAsking(false);
            showNames();
          }}
          title={label}
          variant="default"
        />
      )}
    </>
  );
}

export function OwnAiSettings({ ai, company }: { ai: OwnAi; company: string }) {
  return (
    <>
      <ConnectOwnAi />
      <ListGroup>
        <SuggestSwitch ai={ai} company={company} />
        <NamesSwitch ai={ai} company={company} />
      </ListGroup>
    </>
  );
}
