"use client";

import { type StaffWriteOutcome } from "@/lib/staff-approval-contract";
import { submitWithPasskey } from "@/lib/submit-with-passkey";
import { type AdminActionState, useAdminActionState } from "@/lib/use-admin-action-state";
import { type ContractPlan } from "@zoonk/core/contracts/contract-terms";
import { Button } from "@zoonk/ui/components/button";
import { DrawerClose, DrawerContent, DrawerFooter } from "@zoonk/ui/components/drawer";
import { EnterButton } from "@zoonk/ui/components/enter-button";
import { cn } from "@zoonk/ui/lib/utils";
import { startTransition, useState } from "react";
import { type ContractDraft, type TypedContract, toContractInput, toTyped } from "./contract-draft";
import { ContractFileField } from "./contract-file-field";
import { PlanFields, PriceFields, UseFields } from "./contract-form-fields";
import { ContractPlaces, type Place, type PlaceWords } from "./contract-places";
import { type PeopleWords } from "./contract-words";
import { LabeledField } from "./labeled-field";
import { type PlanHolder, type RunningPlan, findClash } from "./running-plan";

const NOT_AN_AMOUNT = "Write the price as 108,000 or 108,000.50.";

export function ContractForm({
  action,
  draft,
  firstStart,
  holder,
  onGiven,
  people,
  places,
  placeWords,
  plans,
  requestId,
  running,
}: {
  /** Reads `ownerId` and `contract` from the form. */
  action: (formData: FormData) => Promise<StaffWriteOutcome>;
  draft: ContractDraft;
  /** The first day it can start. Left out by a product that can write down days that passed. */
  firstStart?: string;
  holder: PlanHolder;
  onGiven: () => void;
  people: PeopleWords;
  places: readonly Place[];
  placeWords: PlaceWords;
  plans: readonly ContractPlan[];
  requestId: string | null;
  running: readonly RunningPlan[];
}) {
  const [typed, setTyped] = useState<TypedContract>(() => toTyped(draft));
  const [fileError, setFileError] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const type = (next: Partial<TypedContract>) => setTyped((before) => ({ ...before, ...next }));
  const clash = findClash({ asked: typed, holder, plans: running });

  const [state, formAction, isGiving] = useAdminActionState<AdminActionState>({
    action: async (previous, formData) => {
      const submissionId = previous.submissionId + 1;
      const input = toContractInput({ facts: draft.facts, requestId, stops: clash.ids, typed });

      if (!input) {
        return { error: NOT_AN_AMOUNT, submissionId };
      }

      formData.set("ownerId", holder.ownerId);
      formData.set("contract", JSON.stringify(input));
      const { error } = await submitWithPasskey(action, formData);
      return { error, submissionId };
    },
    initialState: { error: null, submissionId: 0 },
    onSuccess: onGiven,
    report: "inline",
  });

  const problem = fileError ?? state.error;

  return (
    <form
      className="contents"
      // React resets a form after its action, and a select would go back to its first option.
      onSubmit={(event) => {
        event.preventDefault();
        startTransition(() => formAction(new FormData()));
      }}
    >
      <DrawerContent className="grid gap-x-4 gap-y-5 pt-3 sm:grid-cols-2">
        <PlanFields
          firstStart={firstStart}
          onType={type}
          people={people}
          plans={plans}
          typed={typed}
        />
        <PriceFields onType={type} people={people} typed={typed} />
        <UseFields onType={type} people={people} typed={typed} />

        {places.length > 1 && (
          <ContractPlaces
            coveredIds={typed.coveredIds}
            onChange={(coveredIds) => type({ coveredIds })}
            places={places}
            words={placeWords}
          />
        )}

        <LabeledField className="sm:col-span-2" label="Signed contract">
          {(id) => (
            <ContractFileField
              file={typed.file}
              id={id}
              isSending={isSending}
              onChange={(file) => type({ file })}
              onError={setFileError}
              onSending={setIsSending}
            />
          )}
        </LabeledField>
      </DrawerContent>

      <DrawerFooter
        note={
          // Always a line tall, so the sheet doesn't grow when a plan would stop or something fails.
          <p
            aria-live="polite"
            className={cn("min-h-5 text-sm", problem && "text-destructive-text")}
            key={state.submissionId}
          >
            {problem ?? clash.words}
          </p>
        }
      >
        <DrawerClose
          render={
            <Button size="lg" variant="outline">
              Cancel
            </Button>
          }
        />
        <EnterButton busy={isGiving} disabled={clash.blocks || isSending} type="submit">
          Give the plan
        </EnterButton>
      </DrawerFooter>
    </form>
  );
}
