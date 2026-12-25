"use client";

import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@zoonk/ui/components/input-group";
import { Spinner } from "@zoonk/ui/components/spinner";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { type Address, type AddressProblem } from "./use-address";

const ENDS_WITH = ".zoonk.app";

export function useAddressWords() {
  const t = useExtracted();

  return function addressWords(problem: AddressProblem): string {
    switch (problem) {
      case "taken":
        return t({
          description:
            "Under the address someone picks for their company's page, when another company has it, had it, or is known by that name.",
          message: "Someone else goes by this name. Try another.",
        });
      case "reserved":
        return t("This address can’t be used. Try another.");
      case "full":
        return t({
          description:
            "Under the address someone picks for their company's page. A page keeps its old addresses, and this one already has as many as it can.",
          message: "This page has too many addresses. Write to hello@zoonk.com for another.",
        });
      case "limited":
        return t("Too many tries. Try again in a while.");
      case "failed":
      case "refused":
        return t("Something went wrong. Try again in a moment.");
      default:
        return problem satisfies never;
    }
  };
}

function AddressMark({ status }: Pick<Address, "status">) {
  const t = useExtracted();

  if (status === "checking") {
    return <Spinner aria-label={t("Checking...")} className="size-4" />;
  }

  return status === "available" ? <DoneMark /> : null;
}

/** The name before `.zoonk.app`, with a check beside it while it's free. `action` sits at its end. */
export function AddressField({
  action,
  address,
  hideLabel = false,
}: {
  action?: React.ReactNode;
  address: Address;
  /** Where a title over it says it already. */
  hideLabel?: boolean;
}) {
  const t = useExtracted();
  const words = useAddressWords();
  const id = useId();
  const { change, problem, status, typed } = address;

  return (
    <Field>
      <FieldLabel className={cn(hideLabel && "sr-only")} htmlFor={id}>
        {t("Your page’s address")}
      </FieldLabel>
      <div className="flex gap-2">
        <InputGroup className="flex-1">
          <InputGroupInput
            aria-describedby={`${id}-problem`}
            aria-invalid={problem !== null}
            autoCapitalize="none"
            autoComplete="off"
            autoCorrect="off"
            id={id}
            onChange={(event) => change(event.target.value)}
            required
            spellCheck={false}
            value={typed}
          />
          <InputGroupAddon align="inline-end">
            {status !== "kept" && (
              <span className="flex size-4 items-center" data-status={status}>
                <AddressMark status={status} />
              </span>
            )}
            <InputGroupText>{ENDS_WITH}</InputGroupText>
          </InputGroupAddon>
        </InputGroup>
        {action}
      </div>
      {/* One line fits in the room under the field, so it comes and goes without moving anything. */}
      <p
        aria-live="polite"
        className="text-destructive-text -mt-2 -mb-4 min-h-5 text-sm"
        id={`${id}-problem`}
      >
        {status === "available" && <span className="sr-only">{t("You can use this address")}</span>}
        {problem && words(problem)}
      </p>
    </Field>
  );
}
