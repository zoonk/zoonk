"use client";

import { EditTextDialog } from "@zoonk/learn/_components/edit-text-dialog";
import { useExtracted } from "next-intl";
import { useMemo } from "react";

const MAX_TITLE = 80;

/** Names a course or a lesson somebody starts themselves. */
export function NameSheet({
  onName,
  ...sheet
}: Pick<React.ComponentProps<typeof EditTextDialog>, "onClose" | "saveLabel" | "title"> & {
  /** `requestId` makes the same press sent again, after a line that dropped, make no second one. */
  onName: (named: { requestId: string; title: string }) => Promise<boolean>;
}) {
  const t = useExtracted();
  const requestId = useMemo(() => crypto.randomUUID(), []);

  return (
    <EditTextDialog
      {...sheet}
      label={t({
        description: "[item-name] A field: what a course is called.",
        id: "itemName",
        message: "Name",
      })}
      maxLength={MAX_TITLE}
      onSave={(title) => onName({ requestId, title })}
      value=""
    />
  );
}
