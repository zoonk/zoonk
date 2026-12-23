"use client";

import { AdminBarMenu } from "@/components/admin-bar-buttons";
import { AdminConfirmDialog } from "@/components/admin-confirm-dialog";
import { LabeledField } from "@/components/contracts/labeled-field";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { Input } from "@zoonk/ui/components/input";
import { Textarea } from "@zoonk/ui/components/textarea";
import { BanIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { declineRequestAction } from "./_actions/decline-request";
import { endPlanAction } from "./_actions/end-plan";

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
export function SchoolMenu({
  name,
  requestId,
  running,
  schoolId,
  today,
}: {
  name: string;
  requestId: string | null;
  /** The contract that can still be ended. */
  running: { endsOn: string; id: string } | null;
  schoolId: string | null;
  today: string;
}) {
  const [dialog, setDialog] = useState<"decline" | "end" | null>(null);
  const [lastDay, setLastDay] = useState(today);

  const dialogOf = (kind: "decline" | "end") => ({
    onOpenChange: (open: boolean) => setDialog(open ? kind : null),
    open: dialog === kind,
  });

  if (!requestId && !running) {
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
        description="Everything goes on for 30 days after its last. Then it's read only, with 90 days to take the records."
        destructive
        title={`End ${name}’s plan?`}
      >
        <input name="contractId" type="hidden" value={running?.id ?? ""} />
        <input name="schoolId" type="hidden" value={schoolId ?? ""} />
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
    </>
  );
}
