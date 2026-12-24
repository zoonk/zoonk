"use client";

import { FormSheet } from "@/components/people/form-sheet";
import { saveRoleAction } from "@/lib/access-actions";
import { useChange } from "@/lib/use-change";
import { ROLE_REACHES, type RoleReach } from "@zoonk/core/schools/roles/role-list";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { getRolePath } from "./role-table";
import { useReachNames } from "./use-area-names";
import { useRoleProblems } from "./use-role-problems";

const MAX_NAME = 60;

/** A job this school has and no other does. It sees nothing until its own page says what. */
export function NewRole({ schoolId }: { schoolId: string }) {
  const t = useExtracted();
  const id = useId();
  const router = useRouter();
  const why = useRoleProblems();
  const reaches = useReachNames();
  const { change, pending } = useChange();
  const [isOpen, setIsOpen] = useState(false);
  const [name, setName] = useState("");
  const [reach, setReach] = useState<RoleReach>("school");

  const save = () =>
    change(() => saveRoleAction({ access: {}, own: { name, reach }, role: null, schoolId }), {
      onDone: ({ role }) => router.push(getRolePath(role)),
      why,
    });

  return (
    <>
      <Button
        icon={<PlusIcon aria-hidden="true" />}
        onClick={() => setIsOpen(true)}
        size="bar"
        type="button"
        variant="outline"
      >
        {t("New role")}
      </Button>
      <FormSheet
        action={t({ description: "Makes a new role.", message: "Continue" })}
        busy={pending}
        canSave={name.trim().length > 0}
        onClose={() => setIsOpen(false)}
        onSave={save}
        open={isOpen}
        title={t("New role")}
      >
        <Field>
          <FieldLabel htmlFor={`${id}-name`}>
            {t({
              description: "[profile-or-buddy-name] What a person, a class or a role is called.",
              message: "Name",
            })}
          </FieldLabel>
          <Input
            autoComplete="off"
            id={`${id}-name`}
            maxLength={MAX_NAME}
            onChange={(event) => setName(event.target.value)}
            placeholder={t({
              description: "An example of a job at a school.",
              message: "Librarian",
            })}
            value={name}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor={`${id}-reach`}>{t("Whose records?")}</FieldLabel>
          <NativeSelect
            id={`${id}-reach`}
            onChange={(event) => {
              const picked = ROLE_REACHES.find((known) => known === event.target.value);
              setReach(picked ?? "school");
            }}
            value={reach}
          >
            {ROLE_REACHES.map((known) => (
              <NativeSelectOption key={known} value={known}>
                {reaches[known]}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
      </FormSheet>
    </>
  );
}
