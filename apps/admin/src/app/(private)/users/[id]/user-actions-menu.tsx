"use client";

import { AdminBarMenu } from "@/components/admin-bar-buttons";
import { AdminConfirmDialog } from "@/components/admin-confirm-dialog";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { Input } from "@zoonk/ui/components/input";
import { Label } from "@zoonk/ui/components/label";
import { Textarea } from "@zoonk/ui/components/textarea";
import {
  BanIcon,
  CalendarXIcon,
  ChartNoAxesColumnIcon,
  LogOutIcon,
  UserCheckIcon,
} from "lucide-react";
import { useState } from "react";
import { banUserAction } from "./_actions/ban-user";
import { clearBirthYearAction } from "./_actions/clear-birth-year";
import { revokeSessionsAction } from "./_actions/revoke-sessions";
import { unbanUserAction } from "./_actions/unban-user";
import { updateUserAnalyticsDisabledAction } from "./_actions/update-user-analytics-disabled";

type UserDialog = "analytics" | "ban" | "birthYear" | "signOut" | "unban";

export function UserActionsMenu({
  analyticsDisabled,
  banned,
  hasBirthYear,
  userId,
  userName,
}: {
  analyticsDisabled: boolean;
  banned: boolean;
  hasBirthYear: boolean;
  userId: string;
  userName: string;
}) {
  const [dialog, setDialog] = useState<UserDialog | null>(null);

  const dialogProps = (name: UserDialog) => ({
    onOpenChange: (open: boolean) => setDialog(open ? name : null),
    open: dialog === name,
  });

  const userField = <input name="userId" type="hidden" value={userId} />;

  return (
    <>
      <AdminBarMenu label="User actions">
        <DropdownMenuItem onClick={() => setDialog("signOut")}>
          <LogOutIcon aria-hidden="true" />
          Log out everywhere
        </DropdownMenuItem>

        <DropdownMenuItem onClick={() => setDialog("analytics")}>
          <ChartNoAxesColumnIcon aria-hidden="true" />
          {analyticsDisabled ? "Include in analytics" : "Exclude from analytics"}
        </DropdownMenuItem>

        {hasBirthYear && (
          <DropdownMenuItem onClick={() => setDialog("birthYear")}>
            <CalendarXIcon aria-hidden="true" />
            Clear the year they gave
          </DropdownMenuItem>
        )}

        {banned ? (
          <DropdownMenuItem onClick={() => setDialog("unban")}>
            <UserCheckIcon aria-hidden="true" />
            Unban
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem onClick={() => setDialog("ban")} variant="destructive">
            <BanIcon aria-hidden="true" />
            Ban
          </DropdownMenuItem>
        )}
      </AdminBarMenu>

      <AdminConfirmDialog
        {...dialogProps("signOut")}
        action={revokeSessionsAction}
        confirmLabel="Log out"
        description="They'll need to log in again on every device."
        title={`Log ${userName} out everywhere?`}
      >
        {userField}
      </AdminConfirmDialog>

      <AdminConfirmDialog
        {...dialogProps("analytics")}
        action={updateUserAnalyticsDisabledAction}
        confirmLabel={analyticsDisabled ? "Include" : "Exclude"}
        description={
          analyticsDisabled
            ? "Their activity counts in Stats and Home again."
            : "Their activity stops counting in Stats and Home. Use it for staff and test accounts."
        }
        title={
          analyticsDisabled
            ? `Include ${userName} in analytics?`
            : `Exclude ${userName} from analytics?`
        }
      >
        {userField}
        <input name="analyticsDisabled" type="hidden" value={String(!analyticsDisabled)} />
      </AdminConfirmDialog>

      <AdminConfirmDialog
        {...dialogProps("birthYear")}
        action={clearBirthYearAction}
        confirmLabel="Clear"
        description="For someone who typed the wrong birth year. They're asked again when they publish their page."
        title={`Clear the birth year ${userName} gave?`}
      >
        {userField}
      </AdminConfirmDialog>

      <AdminConfirmDialog
        {...dialogProps("unban")}
        action={unbanUserAction}
        confirmLabel="Unban"
        description="They can log in again."
        title={`Unban ${userName}?`}
      >
        {userField}
      </AdminConfirmDialog>

      <AdminConfirmDialog
        {...dialogProps("ban")}
        action={banUserAction}
        confirmLabel="Ban"
        description="They're logged out everywhere and can't log back in until you unban them."
        destructive
        sheet
        title={`Ban ${userName}?`}
      >
        {userField}
        <BanFields />
      </AdminConfirmDialog>
    </>
  );
}

function BanFields() {
  // React resets uncontrolled fields after a form action, and a failed ban keeps what was typed.
  const [reason, setReason] = useState("");
  const [expires, setExpires] = useState("");

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="reason">Reason (optional)</Label>
        <Textarea
          id="reason"
          name="reason"
          onChange={(event) => setReason(event.target.value)}
          value={reason}
        />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="expires">Ends on (optional)</Label>
        <Input
          id="expires"
          name="expires"
          onChange={(event) => setExpires(event.target.value)}
          type="date"
          value={expires}
        />
      </div>
    </div>
  );
}
