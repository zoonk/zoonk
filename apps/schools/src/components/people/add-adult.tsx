"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { TextField } from "@/components/app/text-field";
import { addGuardianAction } from "@/lib/people-actions";
import { useChange } from "@/lib/use-change";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { LanguageField } from "./language-field";
import { NameFields } from "./name-fields";
import { usePersonReasons } from "./use-person-reasons";

/** Who answers for a child and how to reach them, in one go: without a phone or an email nobody can write to them. */
export function AddAdult({
  hasContact,
  name,
  onClose,
  personId,
}: {
  /** False for whoever may add an adult and not their phone. */
  hasContact: boolean;
  /** The student they answer for. */
  name: string;
  onClose: () => void;
  personId: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const { change, pending } = useChange(usePersonReasons());
  const [givenName, setGivenName] = useState("");
  const [familyName, setFamilyName] = useState("");
  const [relation, setRelation] = useState("");
  const [address, setAddress] = useState("");
  const [language, setLanguage] = useState<string>(locale);

  return (
    <FormSheet
      action={t("Add")}
      busy={pending}
      canSave={givenName.trim() !== "" && relation.trim() !== ""}
      onClose={onClose}
      onSubmit={() =>
        change(
          () =>
            addGuardianAction({
              adult: {
                contact: address.trim() ? { address, language } : null,
                familyName: familyName.trim() || null,
                givenName,
              },
              getsMessages: true,
              mayPickUp: false,
              maySee: true,
              personId,
              relation: relation.trim(),
            }),
          { onDone: onClose },
        )
      }
      title={t("Add an adult for {name}", { name })}
    >
      <NameFields
        family={{ onChange: setFamilyName, value: familyName }}
        given={{ onChange: setGivenName, value: givenName }}
      />
      <TextField
        autoComplete="off"
        label={t({
          description:
            "Over an empty box: who an adult is to a student, such as their grandmother. {name} is the student.",
          message: "Who they are to {name}",
          values: { name },
        })}
        onChange={setRelation}
        placeholder={t({
          description: "An example of who an adult is to a child, in an empty box.",
          message: "Grandmother",
        })}
        required
        value={relation}
      />
      {hasContact && (
        <>
          <TextField
            autoComplete="off"
            label={t("Phone or email")}
            onChange={setAddress}
            value={address}
          />
          <LanguageField onChange={setLanguage} value={language} />
        </>
      )}
    </FormSheet>
  );
}

/** Adds one more adult to a student's family, by the title of its page. */
export function AddAdultButton({
  isMain = false,
  startsOpen = false,
  ...adult
}: Omit<React.ComponentProps<typeof AddAdult>, "onClose"> & {
  /** The page has nobody yet, and this is the thing to do. */
  isMain?: boolean;
  /** They came to add somebody. */
  startsOpen?: boolean;
}) {
  const t = useExtracted();
  const [isOpen, setIsOpen] = useState(startsOpen);

  return (
    <>
      {isMain ? (
        <EnterButton aria-haspopup="dialog" onClick={() => setIsOpen(true)} size="lg">
          {t("Add an adult")}
        </EnterButton>
      ) : (
        <Button
          aria-haspopup="dialog"
          icon={<PlusIcon aria-hidden="true" />}
          onClick={() => setIsOpen(true)}
          size="lg"
          variant="outline"
        >
          {t("Add an adult")}
        </Button>
      )}
      {isOpen && <AddAdult {...adult} onClose={() => setIsOpen(false)} />}
    </>
  );
}
