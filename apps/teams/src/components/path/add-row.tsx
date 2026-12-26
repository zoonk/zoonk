"use client";

import { Button } from "@zoonk/ui/components/button";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type Choices } from "./row-fields";
import { RowSheet } from "./row-sheet";

export function AddRow(props: {
  choices: Choices;
  company: string;
  pathId: string;
  people: number;
}) {
  const t = useExtracted();
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <Button onClick={() => setIsOpen(true)} size="bar" variant="outline">
        <PlusIcon aria-hidden="true" data-icon="inline-start" />
        {t("Add")}
      </Button>
      {isOpen && <RowSheet {...props} onClose={() => setIsOpen(false)} row={null} />}
    </>
  );
}
