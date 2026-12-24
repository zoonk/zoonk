"use client";

import { goLiveAction } from "@/lib/setup-actions";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { ChangeSaveError } from "@zoonk/learn/_components/save-error";
import { useLeavePage } from "@zoonk/ui/hooks/use-leave-page";
import { StepScreen } from "@zoonk/ui/patterns/company-page/step-screen";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useId, useState, useTransition } from "react";
import { AddressField, useAddressWords } from "../address-field";
import { type AddressProblem, useAddress } from "../use-address";
import { SetupBack } from "./setup-back";

/** The last thing before everyone can open the academy: where they open it. */
export function GoLive({ address: suggested }: { address: string }) {
  const t = useExtracted();
  const formId = useId();
  const words = useAddressWords();
  const address = useAddress({ initial: suggested });
  const [problem, setProblem] = useState<AddressProblem | null>(null);
  const [pending, startTransition] = useTransition();
  const { leave, leaving } = useLeavePage();

  function goLive() {
    setProblem(null);

    startTransition(async () => {
      const { data } = await safeAsync(() => goLiveAction(address.name));

      if (data?.status === "live") {
        leave(data.url);
        return;
      }

      setProblem(data?.status ?? "failed");
    });
  }

  return (
    <StepScreen
      actions={
        <EnterButton
          busy={pending || leaving}
          className="grow lg:grow-0"
          disabled={address.status !== "available"}
          enter="host"
          form={formId}
          size="lg"
          type="submit"
        >
          {t({
            description: "The button that shows a company's academy to everyone.",
            message: "Go live",
          })}
        </EnterButton>
      }
      line={t({
        description:
          "Under the title of the last step before a company's academy opens to everyone: what that costs the company, and who pays for learning there.",
        message: "Free. People learn on their own Zoonk plan.",
      })}
      mark={<SetupBack to="/setup" />}
      note={problem && <ChangeSaveError>{words(problem)}</ChangeSaveError>}
      title={t({
        description: "Title over the web address people will open a company's academy at.",
        message: "Your academy’s address",
      })}
    >
      <form
        id={formId}
        onSubmit={(event) => {
          event.preventDefault();
          goLive();
        }}
      >
        <AddressField address={address} hideLabel />
      </form>
    </StepScreen>
  );
}
