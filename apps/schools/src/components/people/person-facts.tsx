"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { changePersonAction } from "@/lib/people-actions";
import { useChange } from "@/lib/use-change";
import { type SeenPerson } from "@zoonk/core/schools/people/see-person";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { LANGUAGE_CODE_PATTERN } from "@zoonk/utils/languages";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { usePersonReasons } from "./use-person-reasons";

function FactsForm({
  isStudent,
  onClose,
  open,
  person,
}: {
  isStudent: boolean;
  onClose: () => void;
  open: boolean;
  person: SeenPerson;
}) {
  const t = useExtracted();
  const id = useId();
  const { change, pending } = useChange(usePersonReasons());
  const [givenName, setGivenName] = useState(person.givenName);
  const [familyName, setFamilyName] = useState(person.familyName ?? "");
  const [calledName, setCalledName] = useState(person.calledName ?? "");
  const [birthDate, setBirthDate] = useState(person.birthDate ?? "");
  const [numbers, setNumbers] = useState(person.numbers);

  return (
    <FormSheet
      busy={pending}
      canSave={givenName.trim() !== ""}
      onClose={onClose}
      onSubmit={() =>
        change(
          () =>
            changePersonAction({
              facts: {
                birthDate: birthDate || null,
                calledName: calledName.trim() || null,
                familyName: familyName.trim() || null,
                givenName,
                languages: person.languages,
                numbers: numbers.filter(({ value }) => value.trim()),
              },
              personId: person.id,
            }),
          { onDone: onClose },
        )
      }
      open={open}
      title={person.name}
    >
      <Field>
        <FieldLabel htmlFor={`${id}-given`}>{t("First name")}</FieldLabel>
        <Input
          autoComplete="off"
          id={`${id}-given`}
          onChange={(event) => setGivenName(event.target.value)}
          required
          value={givenName}
        />
      </Field>
      {(person.keepsRecords || !isStudent) && (
        <Field>
          <FieldLabel htmlFor={`${id}-family`}>{t("Last name")}</FieldLabel>
          <Input
            autoComplete="off"
            id={`${id}-family`}
            onChange={(event) => setFamilyName(event.target.value)}
            value={familyName}
          />
        </Field>
      )}
      <Field>
        <FieldLabel htmlFor={`${id}-called`}>{t("What people call them")}</FieldLabel>
        <Input
          autoComplete="off"
          id={`${id}-called`}
          onChange={(event) => setCalledName(event.target.value)}
          value={calledName}
        />
      </Field>
      {isStudent && person.keepsRecords && (
        <Field>
          <FieldLabel htmlFor={`${id}-born`}>{t("Date of birth")}</FieldLabel>
          <Input
            id={`${id}-born`}
            onChange={(event) => setBirthDate(event.target.value)}
            type="date"
            value={birthDate}
          />
        </Field>
      )}
      {numbers.map(({ label, value }, index) => (
        <Field key={label}>
          <FieldLabel htmlFor={`${id}-number-${index}`}>{label}</FieldLabel>
          <Input
            autoComplete="off"
            id={`${id}-number-${index}`}
            onChange={(event) =>
              setNumbers(
                numbers.map((one, at) =>
                  at === index ? { ...one, value: event.target.value } : one,
                ),
              )
            }
            value={value}
          />
        </Field>
      ))}
    </FormSheet>
  );
}

/** Names, birth date, numbers and languages, as the office keeps them. */
export function PersonFacts({ isStudent, person }: { isStudent: boolean; person: SeenPerson }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const formatDate = useFormatIsoDate();
  const [isOpen, setIsOpen] = useState(false);
  const languages = new Intl.DisplayNames(locale, { type: "language" });

  // A list says it in the school's own words, which stay as they were written.
  const toLanguage = (said: string) =>
    LANGUAGE_CODE_PATTERN.test(said) ? (languages.of(said) ?? said) : said;

  const known = [
    person.birthDate && {
      name: t("Born"),
      value: formatDate(person.birthDate, "row", { year: "always" }),
    },
    ...person.numbers.map(({ label, value }) => ({ name: label, value })),
    person.languages.length > 0 && {
      name: t("Speaks"),
      value: person.languages.map((said) => toLanguage(said)).join(", "),
    },
  ].filter((fact) => fact !== false && fact !== null && fact !== "");

  // The page's title says the name already, so it's here only when nothing else is.
  const facts =
    known.length > 0
      ? known
      : [
          {
            name: t({
              description: "[profile-or-buddy-name] What a person, a class or a role is called.",
              message: "Name",
            }),
            value: person.name,
          },
        ];

  return (
    <PageSection>
      <PageSectionHeader>
        <PageSectionTitle>{t("Details")}</PageSectionTitle>
        <Button edge="end" onClick={() => setIsOpen(true)} size="sm" variant="ghost">
          {t({ description: "Opens someone's name and details to change them.", message: "Edit" })}
        </Button>
      </PageSectionHeader>
      <ListGroup>
        {facts.map(({ name, value }) => (
          <ListRow className="items-center" key={name}>
            <ListRowContent>
              <ListRowTitle>{name}</ListRowTitle>
            </ListRowContent>
            <span className="text-muted-foreground max-w-3/5 text-end text-sm wrap-break-word">
              {value}
            </span>
          </ListRow>
        ))}
      </ListGroup>
      <FactsForm
        isStudent={isStudent}
        key={String(isOpen)}
        onClose={() => setIsOpen(false)}
        open={isOpen}
        person={person}
      />
    </PageSection>
  );
}
