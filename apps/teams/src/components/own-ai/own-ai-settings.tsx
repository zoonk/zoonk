"use client";

import { useChange } from "@/components/use-change";
import {
  hideNamesAction,
  letAiProposeAction,
  showNamesAction,
} from "@/lib/actions/proposal-actions";
import { type seeOwnAi } from "@zoonk/core/teams/ai/own-ai";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { SwitchSettingRow } from "@zoonk/learn/_components/setting-rows";
import { decideWithPasskey } from "@zoonk/review/decide-with-passkey";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useTransition } from "react";
import { type z } from "zod";
import { ConnectOwnAi } from "./connect-own-ai";

type OwnAi = z.output<typeof seeOwnAi.output>;

/** Whether the company's own AI may suggest things at all. */
export function SuggestSwitch({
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
      description={t("One of you approves each one.")}
      disabled={!canChange || pending}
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

  return (
    <SwitchSettingRow
      checked={seesNames}
      description={t("The names reach whoever makes that AI.")}
      disabled={!canAllowNames || pending || isSigning}
      label={t({
        description: "A switch: a company's own AI, such as Claude, is told who somebody is.",
        message: "It can see people’s names",
      })}
      onCheckedChange={(allowed) =>
        allowed ? showNames() : change(() => hideNamesAction(company))
      }
    />
  );
}

/** In Settings: the ways to connect it, and what the company lets it do. */
export function OwnAiSettings({ ai, company }: { ai: OwnAi; company: string }) {
  const t = useExtracted();

  return (
    <PageSection>
      <PageSectionTitle>
        {t({
          description: "Title over what a company lets its own AI, such as Claude, do.",
          message: "Your own AI",
        })}
      </PageSectionTitle>
      <ConnectOwnAi />
      <ListGroup>
        <SuggestSwitch ai={ai} company={company} />
        <NamesSwitch ai={ai} company={company} />
      </ListGroup>
    </PageSection>
  );
}
