"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { TextField } from "@/components/app/text-field";
import {
  changePersonAction,
  saveHomeAddressAction,
  saveStudentEmailsAction,
} from "@/lib/people-actions";
import { useChange } from "@/lib/use-change";
import { type SeenPerson } from "@zoonk/core/schools/people/see-person";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionHeader } from "@zoonk/learn/_components/page";
import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { LANGUAGE_CODE_PATTERN } from "@zoonk/utils/languages";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { NameFields } from "./name-fields";
import { usePersonReasons } from "./use-person-reasons";

const MAX_ADDRESS = 300;

const MAX_EMAILS = 600;
const NO_EMAILS: readonly string[] = [];

/** Kept with the family's contacts, which not everybody who changes a name may change. */
type Reach = {
  /** They may log in with one of their own. */
  canChangeEmail: boolean;
  canChangeReach: boolean;
  /** They may not log in with one anymore, such as after their class changed grades, so one that's there only goes. */
  canClearEmail: boolean;
  /** What the student logs in with. */
  emails: readonly string[];
  homeAddress: string | null;
};

function FactsForm({
  canChangeEmail,
  canChangeReach,
  canClearEmail,
  emails,
  homeAddress,
  isStudent,
  onClose,
  open,
  person,
}: Reach & { isStudent: boolean; onClose: () => void; open: boolean; person: SeenPerson }) {
  const t = useExtracted();
  const id = useId();
  const { change, pending } = useChange(usePersonReasons());
  const [givenName, setGivenName] = useState(person.givenName);
  const [familyName, setFamilyName] = useState(person.familyName ?? "");
  const [calledName, setCalledName] = useState(person.calledName ?? "");
  const [birthDate, setBirthDate] = useState(person.birthDate ?? "");
  const [address, setAddress] = useState(homeAddress ?? "");
  const ownEmails = emails.join(", ");
  const [email, setEmail] = useState(ownEmails);
  const [numbers, setNumbers] = useState(person.numbers);

  const saveEmails = async () =>
    email.trim() === ownEmails
      ? null
      : saveStudentEmailsAction({ emails: email.trim(), personId: person.id });

  const saveAddress = async () =>
    address.trim() === (homeAddress ?? "")
      ? null
      : saveHomeAddressAction({ address: address.trim() || null, personId: person.id });

  const save = async () => {
    for (const saveOne of [saveEmails, saveAddress]) {
      // oxlint-disable-next-line no-await-in-loop -- The first that's turned down says why.
      const saved = await saveOne();

      if (saved && saved.status !== "ready") {
        return saved;
      }
    }

    return changePersonAction({
      facts: {
        birthDate: birthDate || null,
        calledName: calledName.trim() || null,
        familyName: familyName.trim() || null,
        givenName,
        languages: person.languages,
        numbers: numbers.filter(({ value }) => value.trim()),
      },
      personId: person.id,
    });
  };

  return (
    <FormSheet
      busy={pending}
      canSave={givenName.trim() !== ""}
      onClose={onClose}
      onSubmit={() => change(save, { onDone: onClose })}
      open={open}
      title={person.name}
    >
      <NameFields
        family={
          person.keepsRecords || !isStudent ? { onChange: setFamilyName, value: familyName } : null
        }
        given={{ onChange: setGivenName, value: givenName }}
      />
      <TextField
        autoComplete="off"
        label={t("What people call them")}
        onChange={setCalledName}
        value={calledName}
      />
      {isStudent && person.keepsRecords && (
        <TextField
          label={t("Date of birth")}
          onChange={setBirthDate}
          type="date"
          value={birthDate}
        />
      )}
      {canChangeEmail && (
        <TextField
          autoComplete="off"
          label={t("Student’s own email")}
          maxLength={MAX_EMAILS}
          onChange={setEmail}
          value={email}
        />
      )}
      {canClearEmail && email && (
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 text-sm" id={`${id}-email`}>
            <p className="font-medium">{t("Student’s own email")}</p>
            <p className="text-muted-foreground wrap-anywhere">{email}</p>
          </div>
          <Button
            aria-describedby={`${id}-email`}
            onClick={() => setEmail("")}
            size="sm"
            type="button"
            variant="outline"
          >
            {t({
              description: "[company-content] Takes out the email a student logged in with.",
              id: "removeStudentEmail",
              message: "Remove",
            })}
          </Button>
        </div>
      )}
      {canChangeReach && (
        <TextField
          autoComplete="off"
          label={t("Home address")}
          maxLength={MAX_ADDRESS}
          onChange={setAddress}
          value={address}
        />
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
export function PersonFacts({
  canChangeEmail = false,
  canChangeReach = false,
  canClearEmail = false,
  emails = NO_EMAILS,
  homeAddress = null,
  isStudent,
  person,
}: Partial<Reach> & { isStudent: boolean; person: SeenPerson }) {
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
    emails.length > 0 && { name: t("Email"), value: emails.join(", ") },
    homeAddress && { name: t("Home address"), value: homeAddress },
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
        canChangeEmail={canChangeEmail}
        canChangeReach={canChangeReach}
        canClearEmail={canClearEmail}
        emails={emails}
        homeAddress={homeAddress}
        isStudent={isStudent}
        key={String(isOpen)}
        onClose={() => setIsOpen(false)}
        open={isOpen}
        person={person}
      />
    </PageSection>
  );
}
