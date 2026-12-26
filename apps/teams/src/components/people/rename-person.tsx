"use client";

import { renamePersonAction } from "@/lib/actions/company-actions";
import { EditTextDialog } from "@zoonk/learn/_components/edit-text-dialog";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";

const MAX_NAME = 80;

export function RenamePerson({
  company,
  onClose,
  person: { id: personId, name },
}: {
  company: string;
  onClose: () => void;
  person: { id: string; name: string };
}) {
  const t = useExtracted();

  return (
    <EditTextDialog
      label={t({
        description: "[profile-or-buddy-name] A field: somebody's name on their training record.",
        message: "Name",
      })}
      maxLength={MAX_NAME}
      onClose={onClose}
      onSave={async (typed) => {
        const renamed = await renamePersonAction(company, { name: typed, personId });

        if (renamed.status === "refused") {
          showErrorToast(
            t({
              description: "Somebody who isn't an owner tried to change an owner's name.",
              message: "Only an owner can rename an owner.",
            }),
          );

          return false;
        }

        if (renamed.status !== "ready") {
          throw new Error(`Couldn't rename a person: ${renamed.status}`);
        }

        return true;
      }}
      title={t({ description: "Menu item: changes a team's name.", message: "Rename" })}
      value={name}
    />
  );
}
