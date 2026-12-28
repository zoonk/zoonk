"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { TextField } from "@/components/app/text-field";
import { addGuardianAction } from "@/lib/people-actions";
import { useChange } from "@/lib/use-change";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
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
        label={t("Who they are to the child")}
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
