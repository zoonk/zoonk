"use client";

import { AdminSheetForm } from "@/components/admin-sheet-form";
import { type StaffWriteOutcome } from "@/lib/staff-approval-contract";
import { submitWithPasskey } from "@/lib/submit-with-passkey";
import { type AdminActionState, useAdminActionState } from "@/lib/use-admin-action-state";
import { type ContractPlan } from "@zoonk/core/contracts/contract-terms";
import { useState, useTransition } from "react";
import {
  type ContractDraft,
  type TypedContract,
  coversNone,
  toContractInput,
  toTyped,
} from "./contract-draft";
import { ContractFileField } from "./contract-file-field";
import { PlanFields, PriceFields } from "./contract-form-fields";
import { ContractPlaces, type Place, type PlaceWords } from "./contract-places";
import { type PeopleWords } from "./contract-words";
import { LabeledField } from "./labeled-field";
import { type RunningPlan, findClash } from "./running-plan";

const NOT_AN_AMOUNT = "Write the price as 108,000 or 108,000.50.";

/**
 * What was agreed by phone or on paper. The page says what differs from one product to another: its plans,
 * what the people are called, the places a contract can cover, and the action that knows whose it is.
 */
export function ContractForm({
  action,
  draft,
  onGiven,
  ownerId,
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
  onGiven: () => void;
  ownerId: string;
  people: PeopleWords;
  places: readonly Place[];
  placeWords: PlaceWords;
  plans: readonly ContractPlan[];
  requestId: string | null;
  running: readonly RunningPlan[];
}) {
  const [typed, setTyped] = useState<TypedContract>(() => toTyped(draft));
  const [fileError, setFileError] = useState<string | null>(null);
  const [isSendingFile, startSendingFile] = useTransition();
  const type = (next: Partial<TypedContract>) => setTyped((before) => ({ ...before, ...next }));
  const clash = findClash(running, typed);

  const [state, formAction, isGiving] = useAdminActionState<AdminActionState>({
    action: async (previous, formData) => {
      const submissionId = previous.submissionId + 1;
      const input = toContractInput({ facts: draft.facts, requestId, stops: clash.ids, typed });

      if (!input) {
        return { error: NOT_AN_AMOUNT, submissionId };
      }

      formData.set("ownerId", ownerId);
      formData.set("contract", JSON.stringify(input));
      const { error } = await submitWithPasskey(action, formData);
      return { error, submissionId };
    },
    initialState: { error: null, submissionId: 0 },
    onSuccess: onGiven,
    report: "inline",
  });

  const isEmpty = coversNone(typed);

  return (
    <AdminSheetForm
      className="grid gap-x-4 gap-y-5 pt-3 sm:grid-cols-2"
      disabled={isEmpty || clash.blocks || isSendingFile}
      hint={isEmpty ? `Pick at least one ${placeWords.one}.` : clash.words}
      isSending={isGiving}
      // The contract is what's kept in `typed`, not what the fields hold.
      onSend={() => formAction(new FormData())}
      problem={fileError ?? state.error}
      submissionId={state.submissionId}
      submit="Give the plan"
    >
      <PlanFields onType={type} people={people} plans={plans} typed={typed} />
      <PriceFields onType={type} people={people} typed={typed} />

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
            onChange={(file) => type({ file })}
            onError={setFileError}
            sending={isSendingFile}
            startSending={startSendingFile}
          />
        )}
      </LabeledField>
    </AdminSheetForm>
  );
}
