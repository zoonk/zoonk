"use client";

import { Choices } from "@/components/app/choices";
import { FormSheet } from "@/components/app/form-sheet";
import { Toggle } from "@zoonk/ui/components/toggle";
import { useExtracted } from "next-intl";
import { useState } from "react";

/** Who's in the room, which every decision keeps. */
export function PresentSheet({
  onChange,
  onClose,
  people,
  present,
  title,
}: {
  onChange: (present: string[]) => void;
  onClose: () => void;
  people: readonly string[];
  present: readonly string[];
  title: string;
}) {
  const t = useExtracted();
  const [picked, setPicked] = useState<readonly string[]>(present);

  return (
    <FormSheet
      action={t({ description: "[button] Closes a list of people picked.", message: "Done" })}
      busy={false}
      canSave={picked.length > 0}
      onClose={onClose}
      onSubmit={() => {
        onChange([...picked]);
        onClose();
      }}
      title={title}
    >
      <Choices label={title}>
        {people.map((person) => (
          <Toggle
            key={person}
            onPressedChange={(isPressed) =>
              setPicked((now) =>
                isPressed ? [...now, person] : now.filter((one) => one !== person),
              )
            }
            pressed={picked.includes(person)}
            variant="outline"
          >
            {person}
          </Toggle>
        ))}
      </Choices>
    </FormSheet>
  );
}
