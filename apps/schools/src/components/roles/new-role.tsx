"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { TextField } from "@/components/app/text-field";
import { saveRoleAction } from "@/lib/access-actions";
import { useChange } from "@/lib/use-change";
import { ROLE_REACHES, type RoleReach } from "@zoonk/core/schools/roles/role-list";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { getRolePath } from "./role-table";
import { useReachNames } from "./use-area-names";
import { useRoleProblems } from "./use-role-problems";

const MAX_NAME = 60;

/** A job this school has and no other does. It sees nothing until its own page says what. */
export function NewRole({ schoolId, size }: { schoolId: string; size: "bar" | "sm" }) {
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
      onDone: ({ role }) => {
        // The router keeps this page as it was left, so its sheet closes first.
        setIsOpen(false);
        setName("");
        router.push(getRolePath(role));
      },
      why,
    });

  return (
    <>
      <Button
        icon={<PlusIcon aria-hidden="true" />}
        onClick={() => setIsOpen(true)}
        size={size}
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
        onSubmit={save}
        open={isOpen}
        title={t("New role")}
      >
        <TextField
          autoComplete="off"
          label={t({
            description: "[item-name] What a school, a class, a subject or a role is called.",
            id: "itemName",
            message: "Name",
          })}
          maxLength={MAX_NAME}
          onChange={setName}
          placeholder={t({ description: "An example of a job at a school.", message: "Librarian" })}
          value={name}
        />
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
