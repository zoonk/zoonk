"use client";

import { AdminBarMenu } from "@/components/admin-bar-buttons";
import { AdminConfirmDialog } from "@/components/admin-confirm-dialog";
import { LabeledField } from "@/components/contracts/labeled-field";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { Input } from "@zoonk/ui/components/input";
import { Textarea } from "@zoonk/ui/components/textarea";
import { BanIcon, CreditCardIcon, GaugeIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { declineRequestAction } from "./_actions/decline-request";
import { endPlanAction } from "./_actions/end-plan";
import { liftCeilingAction } from "./_actions/lift-ceiling";
import { stopCardAction } from "./_actions/stop-card";

function WhyField({ required }: { required: boolean }) {
  const [why, setWhy] = useState("");

  return (
    <LabeledField label={required ? "Why" : "Why (optional)"}>
      {(id) => (
        <Textarea
          id={id}
          name="why"
          onChange={(event) => setWhy(event.target.value)}
          required={required}
          value={why}
        />
      )}
    </LabeledField>
  );
}

/** What's done to a customer less often. Nothing to do, no menu. */
export function TeamMenu({
  name,
  requestId,
  running,
  companyId,
  hasCard,
  hasCeiling,
  today,
}: {
  name: string;
  requestId: string | null;
  /** It pays by card, with no day to stop. */
  hasCard: boolean;
  /** It never paid a bill, so ours holds its AI. */
  hasCeiling: boolean;
  /** The contract that can still be ended. */
  running: { endsOn: string; id: string } | null;
  companyId: string | null;
  today: string;
}) {
  const [dialog, setDialog] = useState<"card" | "ceiling" | "decline" | "end" | null>(null);
  const [lastDay, setLastDay] = useState(today);

  const dialogOf = (kind: "card" | "ceiling" | "decline" | "end") => ({
    onOpenChange: (open: boolean) => setDialog(open ? kind : null),
    open: dialog === kind,
  });

  if (!requestId && !running && !hasCard && !hasCeiling) {
    return null;
  }

  return (
    <>
      <AdminBarMenu label={`More for ${name}`}>
        {requestId && (
          <DropdownMenuItem onClick={() => setDialog("decline")}>
            <XIcon aria-hidden="true" />
            Close the request
          </DropdownMenuItem>
        )}
        {hasCeiling && (
          <DropdownMenuItem onClick={() => setDialog("ceiling")}>
            <GaugeIcon aria-hidden="true" />
            Lift our AI ceiling
          </DropdownMenuItem>
        )}
        {hasCard && (
          <DropdownMenuItem onClick={() => setDialog("card")}>
            <CreditCardIcon aria-hidden="true" />
            Stop the card
          </DropdownMenuItem>
        )}
        {running && (
          <DropdownMenuItem onClick={() => setDialog("end")} variant="destructive">
            <BanIcon aria-hidden="true" />
            End the plan
          </DropdownMenuItem>
        )}
      </AdminBarMenu>

      <AdminConfirmDialog
        {...dialogOf("decline")}
        action={declineRequestAction}
        confirmLabel="Close it"
        description="It leaves the list. They can ask again."
        title={`Close ${name}’s request?`}
      >
        <input name="contractId" type="hidden" value={requestId ?? ""} />
        <WhyField required={false} />
      </AdminConfirmDialog>

      <AdminConfirmDialog
        {...dialogOf("end")}
        action={endPlanAction}
        confirmLabel="End it"
        description="After its last day nothing new starts. Everybody can finish what they began, and read and download everything."
        destructive
        title={`End ${name}’s plan?`}
      >
        <input name="contractId" type="hidden" value={running?.id ?? ""} />
        <input name="companyId" type="hidden" value={companyId ?? ""} />
        <LabeledField label="Its last day">
          {(id) => (
            <Input
              id={id}
              // One that went on past its last day has only today or later.
              max={running && running.endsOn >= today ? running.endsOn : undefined}
              min={today}
              name="lastDay"
              onChange={(event) => setLastDay(event.target.value)}
              required
              type="date"
              value={lastDay}
            />
          )}
        </LabeledField>
        <WhyField required />
      </AdminConfirmDialog>

      <AdminConfirmDialog
        {...dialogOf("ceiling")}
        action={liftCeilingAction}
        confirmLabel="Lift it"
        description="Its card never paid a bill. If it doesn’t pay the first one, we pay for all the AI it used."
        title={`Let ${name} use AI with no ceiling of ours?`}
      >
        <input name="companyId" type="hidden" value={companyId ?? ""} />
      </AdminConfirmDialog>

      <AdminConfirmDialog
        {...dialogOf("card")}
        action={stopCardAction}
        confirmLabel="Stop it"
        description="The card pays for its people and AI until the day before. Give the plan with the same first day."
        title={`When does ${name}’s contract start?`}
      >
        <input name="companyId" type="hidden" value={companyId ?? ""} />
        <LabeledField label="The contract’s first day">
          {(id) => (
            <Input defaultValue={today} id={id} min={today} name="startsOn" required type="date" />
          )}
        </LabeledField>
      </AdminConfirmDialog>
    </>
  );
}
