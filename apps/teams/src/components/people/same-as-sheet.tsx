"use client";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { findOtherEntriesAction } from "@/lib/actions/company-actions";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { PersonPicker } from "./person-picker";
import { useJoinPeople } from "./use-join-people";

type Named = { id: string; name: string };

/** For two entries whose names say nothing of each other, such as somebody who goes by another name. */
export function SameAsSheet({
  company,
  onClose,
  person,
}: {
  company: string;
  onClose: () => void;
  person: Named & { hasCome: boolean };
}) {
  const t = useExtracted();
  const [other, setOther] = useState<Named | null>(null);
  const { join, pending } = useJoinPeople({ company, openId: person.id });

  if (!other) {
    return (
      <PersonPicker
        busy={false}
        company={company}
        find={(_, search) => findOtherEntriesAction(company, { personId: person.id, search })}
        onClose={onClose}
        onPick={setOther}
        title={t("Who else is {name}?", { name: person.name })}
      />
    );
  }

  const [listed, came] = person.hasCome ? [other, person] : [person, other];

  return (
    <ConfirmDialog
      action={t({
        description: "A button. Makes two entries of a company's people one person.",
        message: "Make them one",
      })}
      busy={pending}
      description={t("What each was given stays, and they count once. You can’t undo this.")}
      onClose={onClose}
      onConfirm={() => join({ listedId: listed.id, personId: came.id }, onClose)}
      title={t({
        description: "Asked before two entries of a company's people become one.",
        message: "Are {name} and {other} the same person?",
        values: { name: person.name, other: other.name },
      })}
      variant="default"
    />
  );
}
