"use client";

import { useChange } from "@/lib/use-change";
import { ChoiceRows } from "@zoonk/learn/_components/choice-rows";
import { Button } from "@zoonk/ui/components/button";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { Textarea } from "@zoonk/ui/components/textarea";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { FormSheet } from "../app/form-sheet";
import { addToTalkAction } from "./talk-actions";
import { useFoundStudents } from "./use-found-students";

const MAX_WORDS = 500;

/** Somebody a person noticed and no rule did. */
function AddSheet({
  onAdded,
  onClose,
  schoolId,
}: {
  onAdded: () => void;
  onClose: () => void;
  schoolId: string;
}) {
  const t = useExtracted();
  const id = useId();
  const [query, setQuery] = useState("");
  const [personId, setPersonId] = useState<string | null>(null);
  const [words, setWords] = useState("");
  const found = useFoundStudents({ query, schoolId });
  const { change, pending } = useChange();
  const picked = found.find((student) => student.id === personId);

  return (
    <FormSheet
      action={t({ description: "Puts a student on the week's list.", message: "Add" })}
      busy={pending}
      canSave={picked !== undefined}
      onClose={onClose}
      onSubmit={() =>
        picked && change(() => addToTalkAction({ personId: picked.id, words }), { onDone: onAdded })
      }
      title={t({ description: "Puts a student on the week's list.", message: "Add a student" })}
    >
      <Input
        aria-label={t("Student’s name")}
        autoComplete="off"
        onChange={(event) => setQuery(event.target.value)}
        placeholder={t("Student’s name")}
        type="search"
        value={query}
      />
      {found.length > 0 && (
        <ChoiceRows
          choices={found.map((student) => ({
            label: [student.name, student.about].filter(Boolean).join(" · "),
            value: student.id,
          }))}
          label={t("Students")}
          onChange={setPersonId}
          value={picked?.id ?? ""}
        />
      )}
      <Field>
        <FieldLabel htmlFor={`${id}-words`}>{t("What did you see?")}</FieldLabel>
        <Textarea
          id={`${id}-words`}
          maxLength={MAX_WORDS}
          onChange={(event) => setWords(event.target.value)}
          value={words}
        />
      </Field>
    </FormSheet>
  );
}

/** Puts one more student on the list, for whoever may change it. */
export function AddTalk({ onAdded, schoolId }: { onAdded: () => void; schoolId: string }) {
  const t = useExtracted();
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <Button aria-haspopup="dialog" onClick={() => setIsOpen(true)} size="lg" variant="outline">
        <PlusIcon aria-hidden="true" data-icon="inline-start" />
        {t({ description: "Puts a student on the week's list.", message: "Student" })}
      </Button>
      {isOpen && (
        <AddSheet
          onAdded={() => {
            setIsOpen(false);
            onAdded();
          }}
          onClose={() => setIsOpen(false)}
          schoolId={schoolId}
        />
      )}
    </>
  );
}
