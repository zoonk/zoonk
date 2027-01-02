"use client";

import { useExtracted } from "next-intl";
import { useState } from "react";
import { PeopleChecks } from "./people-checks";
import { SaveSheet } from "./save-sheet";

/** Whoever isn't on a new list, to tick each who left. */
export function WhoIsGone({
  onClose,
  onSave,
  people,
}: {
  onClose: () => void;
  onSave: (ids: readonly string[]) => void;
  people: readonly { id: string; name: string }[];
}) {
  const t = useExtracted();
  const [gone, setGone] = useState<readonly string[]>([]);

  const title = t({
    description: "Title of a sheet to tick which of the people missing on a new list left.",
    message: "Who left?",
  });

  return (
    <SaveSheet
      busy={false}
      description={t({
        description: "Under a list of people to tick who left a company.",
        message: "Their courses close once you add the list. The others stay.",
      })}
      disabled={gone.length === 0}
      onClose={onClose}
      onSave={() => onSave(gone)}
      title={title}
    >
      <PeopleChecks label={title} onChange={setGone} people={people} value={gone} />
    </SaveSheet>
  );
}
