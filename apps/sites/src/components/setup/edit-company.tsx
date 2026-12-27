"use client";

import { MAX_COMPANY_LINE, MAX_COMPANY_NAME } from "@zoonk/core/brands/pages/corrections-contract";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { Textarea } from "@zoonk/ui/components/textarea";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";

type Company = { line: string; name: string };

/** Fixes what we say the company is called and what it offers. */
export function EditCompany({
  company,
  onClose,
  onSave,
}: {
  company: Company;
  onClose: () => void;
  onSave: (company: Company) => void;
}) {
  const t = useExtracted();
  const id = useId();
  const [name, setName] = useState(company.name);
  const [line, setLine] = useState(company.line);
  // Saved empty, the line we found would come back.
  const isComplete = Boolean(name.trim() && (line.trim() || !company.line));

  return (
    <Drawer onOpenChange={(open) => !open && onClose()} open>
      <DrawerPopup>
        <form
          className="contents"
          onSubmit={(event) => {
            event.preventDefault();
            onSave({ line: line.trim(), name: name.trim() });
            onClose();
          }}
        >
          <SheetHeader>
            <DrawerTitle>{t("Your company")}</DrawerTitle>
          </SheetHeader>
          <DrawerContent className="flex flex-col gap-5 pt-2">
            <Field>
              <FieldLabel htmlFor={`${id}-name`}>
                {t({
                  description: "[item-name] A company's name.",
                  id: "itemName",
                  message: "Name",
                })}
              </FieldLabel>
              <Input
                autoComplete="organization"
                id={`${id}-name`}
                maxLength={MAX_COMPANY_NAME}
                onChange={(event) => setName(event.target.value)}
                value={name}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor={`${id}-line`}>
                {t({
                  description:
                    "Names the box with one sentence about what a company offers, such as “Fresh bread, pastries and cookies.”",
                  message: "What you offer",
                })}
              </FieldLabel>
              <Textarea
                id={`${id}-line`}
                maxLength={MAX_COMPANY_LINE}
                onChange={(event) => setLine(event.target.value)}
                value={line}
              />
            </Field>
          </DrawerContent>
          <DrawerFooter>
            <Button onClick={onClose} size="lg" type="button" variant="outline">
              {t("Cancel")}
            </Button>
            <EnterButton disabled={!isComplete} size="lg" type="submit">
              {t("Save")}
            </EnterButton>
          </DrawerFooter>
        </form>
      </DrawerPopup>
    </Drawer>
  );
}
