"use client";

import { AdminBarMenu } from "@/components/admin-bar-buttons";
import { AdminConfirmDialog } from "@/components/admin-confirm-dialog";
import { LabeledField } from "@/components/contracts/labeled-field";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { Input } from "@zoonk/ui/components/input";
import { Textarea } from "@zoonk/ui/components/textarea";
import { BanIcon, CalendarPlusIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { declineRequestAction } from "./_actions/decline-request";
import { endPlanAction } from "./_actions/end-plan";
import { extendTrialAction } from "./_actions/extend-trial";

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

type Running = { endsOn: string; id: string; isUpcoming: boolean };

function EndDialog({
  isTrial,
  name,
  running,
  schoolId,
  today,
  ...dialog
}: {
  isTrial: boolean;
  name: string;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  running: Running | null;
  schoolId: string | null;
  today: string;
}) {
  const [lastDay, setLastDay] = useState(today);

  const ids = (
    <>
      <input name="contractId" type="hidden" value={running?.id ?? ""} />
      <input name="schoolId" type="hidden" value={schoolId ?? ""} />
    </>
  );

  if (running?.isUpcoming) {
    return (
      <AdminConfirmDialog
        {...dialog}
        action={endPlanAction}
        confirmLabel="Take it back"
        description="It never starts."
        destructive
        title={`Take back ${name}’s plan?`}
      >
        {ids}
        <input name="lastDay" type="hidden" value={today} />
        <WhyField required />
      </AdminConfirmDialog>
    );
  }

  return (
    <AdminConfirmDialog
      {...dialog}
      action={endPlanAction}
      confirmLabel="End it"
      description={
        isTrial
          ? "It’s read only after that, with 90 days to take the records."
          : "Everything goes on for 30 days after that. Then it’s read only, with 90 days to take the records."
      }
      destructive
      title={`End ${name}’s plan?`}
    >
      {ids}
      <LabeledField label="Its last day">
        {(id) => (
          <Input
            id={id}
            max={running?.endsOn}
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
  );
}

/** What's done to a customer less often. Nothing to do, no menu. */
export function SchoolMenu({
  name,
  requestId,
  running,
  schoolId,
  today,
  trial,
}: {
  name: string;
  requestId: string | null;
  /** The contract that can still be ended, or taken back before it starts. */
  running: Running | null;
  schoolId: string | null;
  today: string;
  /** Its trial, running or over, while no other plan came after it. */
  trial: { endsOn: string; id: string } | null;
}) {
  const [dialog, setDialog] = useState<"decline" | "end" | "extend" | null>(null);

  const dialogOf = (kind: "decline" | "end" | "extend") => ({
    onOpenChange: (open: boolean) => setDialog(open ? kind : null),
    open: dialog === kind,
  });

  if (!requestId && !running && !trial) {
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
        {trial && (
          <DropdownMenuItem onClick={() => setDialog("extend")}>
            <CalendarPlusIcon aria-hidden="true" />
            Make the trial longer
          </DropdownMenuItem>
        )}
        {running && (
          <DropdownMenuItem onClick={() => setDialog("end")} variant="destructive">
            <BanIcon aria-hidden="true" />
            {running.isUpcoming ? "Take the plan back" : "End the plan"}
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
        {...dialogOf("extend")}
        action={extendTrialAction}
        confirmLabel="Save"
        description="Everything opens again if it was over. What it had written still counts."
        title={`Make ${name}’s trial longer?`}
      >
        <input name="contractId" type="hidden" value={trial?.id ?? ""} />
        <input name="schoolId" type="hidden" value={schoolId ?? ""} />
        <LabeledField label="Its new last day">
          {(id) => (
            <Input
              defaultValue={trial?.endsOn}
              id={id}
              min={trial && trial.endsOn > today ? trial.endsOn : today}
              name="lastDay"
              required
              type="date"
            />
          )}
        </LabeledField>
      </AdminConfirmDialog>

      <EndDialog
        {...dialogOf("end")}
        isTrial={trial !== null}
        name={name}
        running={running}
        schoolId={schoolId}
        today={today}
      />
    </>
  );
}
