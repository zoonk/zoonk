"use client";

import { Toggle } from "@zoonk/ui/components/toggle";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { FormSheet } from "./form-sheet";

/** Keeps the current audience until the teacher confirms a new one. */
export function PickStudents({
  active,
  ids,
  label,
  onPick,
  students,
}: {
  active: boolean;
  ids: readonly string[];
  label: string;
  onPick: (ids: string[]) => void;
  students: readonly { id: string; name: string }[];
}) {
  const t = useExtracted();
  const [draft, setDraft] = useState<readonly string[] | null>(null);

  return (
    <>
      <Toggle
        aria-haspopup="dialog"
        onPressedChange={() => setDraft(ids)}
        pressed={active}
        size="lg"
        variant="outline"
      >
        {label}
      </Toggle>
      {draft && (
        <FormSheet
          busy={false}
          canSave={draft.length > 0}
          onClose={() => setDraft(null)}
          onSubmit={() => {
            onPick([...draft]);
            setDraft(null);
          }}
          title={t("Students")}
        >
          <div className="flex flex-wrap gap-2">
            {students.map(({ id, name }) => (
              <Toggle
                className="max-w-full wrap-anywhere whitespace-normal"
                key={id}
                onPressedChange={(checked) =>
                  setDraft(checked ? [...draft, id] : draft.filter((one) => one !== id))
                }
                pressed={draft.includes(id)}
                size="lg"
                variant="outline"
              >
                {name}
              </Toggle>
            ))}
          </div>
        </FormSheet>
      )}
    </>
  );
}
