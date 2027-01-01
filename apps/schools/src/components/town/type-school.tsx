"use client";

import { TextField } from "@/components/app/text-field";
import { Button } from "@zoonk/ui/components/button";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";

const MAX_NAME = 120;

/** A school no list has, by its name alone. It's the only way in where we have no list of the country. */
export function TypeSchool({
  isOpen: isAlwaysOpen,
  onAdd,
}: {
  isOpen: boolean;
  onAdd: (name: string) => void;
}) {
  const t = useExtracted();
  const [isOpen, setIsOpen] = useState(isAlwaysOpen);
  const [name, setName] = useState("");
  const typed = name.trim();

  if (!isOpen) {
    return (
      <Button
        className="self-start"
        edge="start"
        icon={<PlusIcon aria-hidden="true" />}
        onClick={() => setIsOpen(true)}
        type="button"
        variant="ghost"
      >
        {t("A school that isn’t here")}
      </Button>
    );
  }

  return (
    <form
      className="flex items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault();

        if (typed) {
          onAdd(typed);
          setName("");
        }
      }}
    >
      <div className="min-w-0 flex-1">
        <TextField
          autoComplete="off"
          autoFocus={!isAlwaysOpen}
          label={t("School name")}
          maxLength={MAX_NAME}
          onChange={setName}
          value={name}
        />
      </div>
      <Button disabled={!typed} type="submit" variant="outline">
        {t({ description: "Puts what was typed on a list.", message: "Add" })}
      </Button>
    </form>
  );
}
