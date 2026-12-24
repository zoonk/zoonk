"use client";

import { Faces } from "@/components/app/faces";
import { WriteTo } from "@/components/results/write-to";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useState } from "react";

const FACES = 4;

type Thing = React.ComponentProps<typeof WriteTo>["thing"];

/** Who still has it, and a message to them that's already written. */
export function Reminder({
  company,
  thing,
  today,
}: {
  company: string;
  thing: Thing;
  today: Date;
}) {
  const t = useExtracted();
  const [isOpen, setIsOpen] = useState(false);

  return isOpen ? (
    <WriteTo company={company} thing={thing} today={today} />
  ) : (
    <div className="flex items-center justify-between gap-4">
      <Faces more={thing.people.length - FACES} people={thing.people.slice(0, FACES)} />
      <Button onClick={() => setIsOpen(true)} variant="outline">
        {t({
          description:
            "[button] Opens a message, already written, to the people who still have a training.",
          message: "See the reminder",
        })}
      </Button>
    </div>
  );
}
