"use client";

import { type SchoolStart } from "@zoonk/core/schools/schools/school-start";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { Field, FieldGroup, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { useLocalName } from "./use-local-name";

const MOST_TERMS = 6;
const MAX_LENGTH = 120;

export type StartChange = {
  dates?: { ends: string; starts: string };
  grades?: { first: string; last: string };
  name?: string;
  terms?: number;
  town?: string;
};

type FormProps = {
  busy: boolean;
  onChange: (change: StartChange) => void;
  onClose: () => void;
  open: boolean;
  start: SchoolStart;
};

function FactSheet({
  busy,
  children,
  onClose,
  onSave,
  open,
  title,
}: Pick<FormProps, "busy" | "onClose" | "open"> & {
  children: React.ReactNode;
  onSave: () => void;
  title: string;
}) {
  const t = useExtracted();
  const formId = useId();

  return (
    <Drawer onOpenChange={(next) => !next && onClose()} open={open}>
      <DrawerPopup>
        <DrawerHeader closeLabel={t("Close")}>
          <DrawerTitle>{title}</DrawerTitle>
        </DrawerHeader>
        <DrawerContent>
          <form
            id={formId}
            onSubmit={(event) => {
              event.preventDefault();
              onSave();
            }}
          >
            <FieldGroup>{children}</FieldGroup>
          </form>
        </DrawerContent>
        <DrawerFooter>
          <Button busy={busy} form={formId} size="lg" type="submit">
            {t("Save")}
          </Button>
        </DrawerFooter>
      </DrawerPopup>
    </Drawer>
  );
}

export function PlaceForm({ busy, onChange, onClose, open, start }: FormProps) {
  const t = useExtracted();
  const id = useId();
  const [name, setName] = useState(start.name);
  const [town, setTown] = useState(start.town ?? "");

  return (
    <FactSheet
      busy={busy}
      onClose={onClose}
      onSave={() => onChange({ name, ...(town.trim() && { town }) })}
      open={open}
      title={t("Your school")}
    >
      <Field>
        <FieldLabel htmlFor={`${id}-name`}>{t("Name")}</FieldLabel>
        <Input
          id={`${id}-name`}
          maxLength={MAX_LENGTH}
          onChange={(event) => setName(event.target.value)}
          required
          value={name}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor={`${id}-town`}>{t("Town")}</FieldLabel>
        <Input
          id={`${id}-town`}
          maxLength={MAX_LENGTH}
          onChange={(event) => setTown(event.target.value)}
          value={town}
        />
      </Field>
    </FactSheet>
  );
}

export function GradesForm({ busy, onChange, onClose, open, start }: FormProps) {
  const t = useExtracted();
  const id = useId();
  const toName = useLocalName(start.languages);
  const keys = start.allGrades.map(({ key }) => key);
  const [first, setFirst] = useState(start.grades[0]?.key ?? keys[0] ?? "");
  const [last, setLast] = useState(start.grades.at(-1)?.key ?? keys.at(-1) ?? "");

  return (
    <FactSheet
      busy={busy}
      onClose={onClose}
      onSave={() => onChange({ grades: { first, last } })}
      open={open}
      title={t("Your grades")}
    >
      <Field>
        <FieldLabel htmlFor={`${id}-first`}>{t("From")}</FieldLabel>
        <NativeSelect
          id={`${id}-first`}
          onChange={(event) => {
            const picked = event.target.value;
            setFirst(picked);

            if (keys.indexOf(last) < keys.indexOf(picked)) {
              setLast(picked);
            }
          }}
          value={first}
        >
          {start.allGrades.map(({ key, name }) => (
            <NativeSelectOption key={key} value={key}>
              {toName(name)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
      <Field>
        <FieldLabel htmlFor={`${id}-last`}>{t("To")}</FieldLabel>
        <NativeSelect
          id={`${id}-last`}
          onChange={(event) => setLast(event.target.value)}
          value={last}
        >
          {start.allGrades.slice(keys.indexOf(first)).map(({ key, name }) => (
            <NativeSelectOption key={key} value={key}>
              {toName(name)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
    </FactSheet>
  );
}

export function DatesForm({ busy, onChange, onClose, open, start }: FormProps) {
  const t = useExtracted();
  const id = useId();
  const [starts, setStarts] = useState(start.starts);
  const [ends, setEnds] = useState(start.ends);
  const [terms, setTerms] = useState(start.terms);

  return (
    <FactSheet
      busy={busy}
      onClose={onClose}
      onSave={() =>
        onChange({
          ...((starts !== start.starts || ends !== start.ends) && { dates: { ends, starts } }),
          ...(terms !== start.terms && { terms }),
        })
      }
      open={open}
      title={t("Your school year")}
    >
      <Field>
        <FieldLabel htmlFor={`${id}-starts`}>{t("First day")}</FieldLabel>
        <Input
          id={`${id}-starts`}
          max={ends}
          onChange={(event) => setStarts(event.target.value)}
          required
          type="date"
          value={starts}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor={`${id}-ends`}>{t("Last day")}</FieldLabel>
        <Input
          id={`${id}-ends`}
          min={starts}
          onChange={(event) => setEnds(event.target.value)}
          required
          type="date"
          value={ends}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor={`${id}-terms`}>{t("Terms")}</FieldLabel>
        <NativeSelect
          id={`${id}-terms`}
          onChange={(event) => setTerms(Number(event.target.value))}
          value={terms}
        >
          {Array.from({ length: MOST_TERMS }, (_, index) => index + 1).map((count) => (
            <NativeSelectOption key={count} value={count}>
              {count}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
    </FactSheet>
  );
}
