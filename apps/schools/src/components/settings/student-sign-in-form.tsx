"use client";

import { changeSignInSettingsAction } from "@/lib/access-actions";
import { useChange } from "@/lib/use-change";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@zoonk/ui/components/field";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";

type Choice = { id: string; name: string };

/** Nobody can sign in with pictures: every grade types its card's code. */
const NO_GRADE = "";
const NOBODY = "";

function PersonSelect({
  id,
  label,
  onChange,
  people,
  value,
}: {
  id: string;
  label: string;
  onChange: (id: string) => void;
  people: readonly Choice[];
  value: string;
}) {
  const t = useExtracted();

  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <NativeSelect id={id} onChange={(event) => onChange(event.target.value)} value={value}>
        <NativeSelectOption value={NOBODY}>
          {t({ description: "Nobody is picked yet.", message: "Pick someone" })}
        </NativeSelectOption>
        {people.map((person) => (
          <NativeSelectOption key={person.id} value={person.id}>
            {person.name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </Field>
  );
}

/** Who answers when a student asks for help, and how old one is before typing replaces pictures. */
export function StudentSignInForm({
  grades,
  helpers,
  picturesUpTo,
  schoolId,
  staff,
}: {
  grades: readonly Choice[];
  helpers: readonly string[];
  picturesUpTo: string | null;
  schoolId: string;
  staff: readonly Choice[];
}) {
  const t = useExtracted();
  const id = useId();
  const router = useRouter();
  const { change, pending } = useChange();
  const [first, setFirst] = useState(helpers[0] ?? NOBODY);
  const [second, setSecond] = useState(helpers[1] ?? NOBODY);
  const [last, setLast] = useState(picturesUpTo ?? NO_GRADE);

  const isChanged =
    first !== (helpers[0] ?? NOBODY) ||
    second !== (helpers[1] ?? NOBODY) ||
    last !== (picturesUpTo ?? NO_GRADE);

  const save = () =>
    change(
      () =>
        changeSignInSettingsAction({
          helpers: [first, second].filter(Boolean),
          picturesUpTo: last || null,
          schoolId,
        }),
      {
        onDone: () => {
          showSuccessToast(t("Saved"));
          router.refresh();
        },
      },
    );

  return (
    <form
      className="flex flex-col gap-8"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <FieldGroup>
        <p className="text-sm">
          {t("When a student writes that they need someone, these two hear about it.")}
        </p>
        <PersonSelect
          id={`${id}-first`}
          label={t("Who answers first")}
          onChange={setFirst}
          people={staff.filter((person) => person.id !== second)}
          value={first}
        />
        <PersonSelect
          id={`${id}-second`}
          label={t("If they’re away")}
          onChange={setSecond}
          people={staff.filter((person) => person.id !== first)}
          value={second}
        />
      </FieldGroup>
      <Field>
        <FieldLabel htmlFor={`${id}-last`}>{t("Sign in with pictures up to")}</FieldLabel>
        <NativeSelect
          id={`${id}-last`}
          onChange={(event) => setLast(event.target.value)}
          value={last}
        >
          <NativeSelectOption value={NO_GRADE}>
            {t({ description: "No grade signs in with pictures.", message: "No grade" })}
          </NativeSelectOption>
          {grades.map((grade) => (
            <NativeSelectOption key={grade.id} value={grade.id}>
              {grade.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <FieldDescription>{t("Older students type the code on their card.")}</FieldDescription>
      </Field>
      <Button busy={pending} className="self-start" disabled={!isChanged} type="submit">
        {t("Save")}
      </Button>
    </form>
  );
}
