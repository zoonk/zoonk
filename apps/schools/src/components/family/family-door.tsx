"use client";

import { sendFamilyCode } from "@/lib/enter/enter-requests";
import { askCodeByAddressAction } from "@/lib/family-actions";
import { useExtracted } from "next-intl";
import { AddressDoor, type AskedCode, TypedCodeStep } from "../enter/address-door";
import { AccountHere } from "./account-here";
import { useFamilySignIn } from "./use-family-sign-in";

function FamilyTypedCode({ onIn, ...asked }: AskedCode) {
  const { check, here, isChecking, problem, setProblem } = useFamilySignIn({
    next: "/today",
    send: async (typed) => {
      const answer = await sendFamilyCode({ ...typed, ...asked.asked });

      if (answer?.status === "ready" || answer?.status === "joined") {
        onIn();
      }

      return answer;
    },
  });

  return here ? (
    <AccountHere {...here} busy={isChecking} />
  ) : (
    <TypedCodeStep
      {...asked}
      isChecking={isChecking}
      onTyped={check}
      problem={problem}
      setProblem={setProblem}
    />
  );
}

/** A family's way in with no message at hand. */
export function FamilyDoor({ takesPhones }: { takesPhones: boolean }) {
  const t = useExtracted();

  return (
    <AddressDoor
      ask={askCodeByAddressAction}
      code={FamilyTypedCode}
      keptAs="zoonk-family-asked"
      picture="home"
      takesPhones={takesPhones}
      title={
        takesPhones
          ? t("Which email or phone does the school have for you?")
          : t("Which email does the school have for you?")
      }
    />
  );
}
