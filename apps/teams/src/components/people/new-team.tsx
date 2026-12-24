"use client";

import { makeGroupAction } from "@/lib/actions/company-actions";
import { EditTextDialog } from "@zoonk/learn/_components/edit-text-dialog";
import { Button } from "@zoonk/ui/components/button";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";

export const MAX_TEAM_NAME = 80;

export function NewTeam({
  company,
  onMade,
}: {
  company: string;
  onMade?: (team: { id: string; name: string }) => void;
}) {
  const t = useExtracted();
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        className="self-start"
        icon={<PlusIcon aria-hidden="true" />}
        onClick={() => setOpen(true)}
        variant="outline"
      >
        {t("New team")}
      </Button>
      {open && (
        <EditTextDialog
          label={t("Team name")}
          maxLength={MAX_TEAM_NAME}
          onClose={() => setOpen(false)}
          onSave={async (name) => {
            const made = await makeGroupAction(company, name);

            if (made.status === "refused") {
              showErrorToast(t("You have a team with that name."));
              return false;
            }

            if (made.status !== "ready") {
              throw new Error(`Couldn't make a team: ${made.status}`);
            }

            onMade?.(made.data);
            return true;
          }}
          title={t("New team")}
          value=""
        />
      )}
    </>
  );
}
