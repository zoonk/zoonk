"use client";

import { TaskHeaderMenu } from "@zoonk/learn/_components/task-header";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { PencilIcon, Trash2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { FormSheet } from "../app/form-sheet";
import { TextField } from "../app/text-field";

const MAX_TITLE = 120;

function RenameTest({
  busy,
  onClose,
  onRename,
  title: before,
}: {
  busy: boolean;
  onClose: () => void;
  onRename: (title: string) => void;
  title: string;
}) {
  const t = useExtracted();
  const [title, setTitle] = useState(before);

  return (
    <FormSheet
      busy={busy}
      canSave={title.trim().length > 0}
      onClose={onClose}
      onSubmit={() => onRename(title.trim())}
      title={t("Rename the test")}
    >
      <TextField
        autoComplete="off"
        autoFocus
        label={t("Title")}
        maxLength={MAX_TITLE}
        onChange={setTitle}
        value={title}
      />
    </FormSheet>
  );
}

/** What's rarer about a test while it's being made, whether one class takes it or many. */
export function DraftTestMenu({
  busy,
  children,
  onDelete,
  onRename,
  title,
}: {
  busy: boolean;
  /** Its own jobs, between the title and deleting it. */
  children?: React.ReactNode;
  onDelete: () => void;
  onRename: (title: string, done: { onDone: () => void }) => void;
  title: string;
}) {
  const t = useExtracted();
  const [isRenaming, setIsRenaming] = useState(false);
  const close = () => setIsRenaming(false);

  return (
    <>
      <TaskHeaderMenu>
        <DropdownMenuItem onClick={() => setIsRenaming(true)}>
          <PencilIcon aria-hidden="true" />
          {t("Rename")}
        </DropdownMenuItem>
        {children}
        <DropdownMenuItem disabled={busy} onClick={onDelete}>
          <Trash2Icon aria-hidden="true" />
          {t("Delete")}
        </DropdownMenuItem>
      </TaskHeaderMenu>
      {isRenaming && (
        <RenameTest
          busy={busy}
          onClose={close}
          onRename={(next) => onRename(next, { onDone: close })}
          title={title}
        />
      )}
    </>
  );
}
