"use client";

import { changeSignInSettingsAction } from "@/lib/access-actions";
import { useSettingChange } from "@/lib/use-setting-change";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { SelectRow } from "@zoonk/learn/_components/select-row";
import { useExtracted } from "next-intl";
import { useOptimistic } from "react";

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
  const { change } = useSettingChange();
  const [last, show] = useOptimistic(picturesUpTo ?? NO_GRADE);
  const none = t({ description: "No grade signs in with pictures.", message: "No grade" });

  if (grades.length === 0) {
    return null;
  }

  return (
    <ListGroup>
      <SelectRow
        description={t("Other students use a card code or their own email.")}
        label={t("Log in with pictures up to")}
        onChange={(next) =>
          change(() => changeSignInSettingsAction({ picturesUpTo: next || null, schoolId }), {
            show: () => show(next),
          })
        }
        shown={grades.find(({ id }) => id === last)?.name ?? none}
        value={last}
      >
        <option value={NO_GRADE}>{none}</option>
        {grades.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </SelectRow>
    </ListGroup>
  );
}
