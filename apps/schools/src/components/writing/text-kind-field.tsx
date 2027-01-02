"use client";

import { type Rubrics } from "@zoonk/core/schools/writing/see-rubrics";
import { Button } from "@zoonk/ui/components/button";
import { ChevronsUpDownIcon, PenLineIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { FormSheet } from "../app/form-sheet";
import { ON_COVER_CLASS } from "../look/school-cover";
import { RubricFields } from "./rubric-fields";
import { useTextKindNames } from "./use-kind-names";

type Fields = React.ComponentProps<typeof RubricFields>;

/** What kind of text a class writes, beside who writes it and when. A press opens the kinds and what each is read for. */
export function TextKindField({
  rubrics,
  textKind,
  ...fields
}: Pick<Fields, "onChange" | "rubric" | "textKind"> & { rubrics: Rubrics }) {
  const t = useExtracted();
  const names = useTextKindNames();
  const [isOpen, setIsOpen] = useState(false);
  const close = () => setIsOpen(false);

  const title = t({
    description: "Over the kinds of text a class could write, such as a letter or a story.",
    message: "Kind of text",
  });

  return (
    <>
      <Button
        aria-haspopup="dialog"
        className={ON_COVER_CLASS}
        onClick={() => setIsOpen(true)}
        size="lg"
        variant="outline"
      >
        <PenLineIcon aria-hidden="true" data-icon="inline-start" />
        {names[textKind]}
        <ChevronsUpDownIcon
          aria-hidden="true"
          className="text-muted-foreground"
          data-icon="inline-end"
        />
      </Button>
      {isOpen && (
        <FormSheet
          action={t({
            description: "[button] Closes a sheet, keeping what was picked.",
            message: "Done",
          })}
          busy={false}
          onClose={close}
          onSubmit={close}
          title={title}
        >
          <RubricFields {...fields} label={title} rubrics={rubrics} textKind={textKind} />
        </FormSheet>
      )}
    </>
  );
}
