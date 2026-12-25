"use client";

import { EditTextDialog } from "@zoonk/learn/_components/edit-text-dialog";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { PencilIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { MAX_NAME, NameField } from "./name-field";

/** Asks only an account that has no name. Whoever has one sees it, and changes it when it isn't what work calls them. */
export function KnownName({
  accountName,
  onChange,
  value,
}: {
  accountName: string;
  onChange: (name: string) => void;
  value: string;
}) {
  const t = useExtracted();
  const [isEditing, setIsEditing] = useState(false);

  if (accountName.trim() === "") {
    return <NameField onChange={onChange} value={value} />;
  }

  const label = t("Your name");

  return (
    <>
      <ListGroup>
        <ListRowButton chevron={false} onClick={() => setIsEditing(true)}>
          <ListRowLeading>
            <PersonAvatar person={{ name: value }} />
          </ListRowLeading>
          <ListRowContent>
            <ListRowTitle>{value}</ListRowTitle>
          </ListRowContent>
          <PencilIcon
            aria-label={label}
            className="text-muted-foreground size-4 shrink-0 self-center"
          />
        </ListRowButton>
      </ListGroup>
      {isEditing && (
        <EditTextDialog
          label={label}
          maxLength={MAX_NAME}
          onClose={() => setIsEditing(false)}
          onSave={async (name) => {
            onChange(name);
            return true;
          }}
          title={label}
          value={value}
        />
      )}
    </>
  );
}
