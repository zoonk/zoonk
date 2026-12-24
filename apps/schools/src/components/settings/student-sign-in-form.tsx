"use client";

import { changeSignInSettingsAction } from "@/lib/access-actions";
import { useChange } from "@/lib/use-change";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { Field, FieldDescription, FieldLabel } from "@zoonk/ui/components/field";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";

type Choice = { id: string; name: string };

/** Nobody can sign in with pictures: every grade types its card's code. */
const NO_GRADE = "";

/** How old a student is before typing replaces pictures. */
export function StudentSignInForm({
  grades,
  picturesUpTo,
  schoolId,
}: {
  grades: readonly Choice[];
  picturesUpTo: string | null;
  schoolId: string;
}) {
  const t = useExtracted();
  const id = useId();
  const router = useRouter();
  const { change, pending } = useChange();
  const [last, setLast] = useState(picturesUpTo ?? NO_GRADE);

  const isChanged = last !== (picturesUpTo ?? NO_GRADE);

  const save = () =>
    change(() => changeSignInSettingsAction({ picturesUpTo: last || null, schoolId }), {
      onDone: () => {
        showSuccessToast(
          t({
            description: "[item-status] What someone just changed was saved.",
            message: "Saved",
          }),
        );

        router.refresh();
      },
    });

  return (
    <form
      className="flex flex-col gap-8"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <Field>
        <FieldLabel htmlFor={`${id}-last`}>{t("Log in with pictures up to")}</FieldLabel>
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
