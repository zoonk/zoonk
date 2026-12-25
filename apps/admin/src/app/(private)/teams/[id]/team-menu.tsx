"use client";

import { AdminBarMenu } from "@/components/admin-bar-buttons";
import { AdminConfirmDialog } from "@/components/admin-confirm-dialog";
import { LabeledField } from "@/components/contracts/labeled-field";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { Input } from "@zoonk/ui/components/input";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { BanIcon, GaugeIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { declineRequestAction } from "./_actions/decline-request";
import { endPlanAction } from "./_actions/end-plan";
import { liftCeilingAction } from "./_actions/lift-ceiling";
import { WhyField } from "./why-field";

export function TeamMenu({
  name,
  requestId,
  running,
  companyId,
  hasCeiling,
  today,
}: {
  name: string;
  requestId: string | null;
  /** It never paid a bill, so ours holds its AI. */
  hasCeiling: boolean;
  running: { from: Date; id: string; to: Date | null } | null;
  companyId: string | null;
  today: string;
}) {
  const [dialog, setDialog] = useState<"ceiling" | "decline" | "end" | null>(null);
  const [lastDay, setLastDay] = useState(today);

  const dialogOf = (kind: "ceiling" | "decline" | "end") => ({
    onOpenChange: (open: boolean) => setDialog(open ? kind : null),
    open: dialog === kind,
  });

  if (!requestId && !running && !hasCeiling) {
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
              max={running?.to ? toIsoDay(running.to) : undefined}
              min={running ? toIsoDay(running.from) : today}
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
    </>
  );
}
