"use client";

import { useRoleName } from "@/components/people/role-name";
import { type ClassChoice, GiveRoleSheet } from "@/components/roles/give-role";
import { type SchoolRoleShape } from "@zoonk/core/schools/roles/role-list";
import { Button } from "@zoonk/ui/components/button";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";

/** Somebody who works here and isn't in the records yet. Without an email they join the list, and get a code on paper. */
export function AddStaff({
  classes,
  roles,
  schoolId,
}: {
  classes: readonly ClassChoice[];
  roles: readonly Pick<SchoolRoleShape, "name" | "reach" | "role">[];
  schoolId: string;
}) {
  const t = useExtracted();
  const nameRole = useRoleName();
  const [isAdding, setIsAdding] = useState(false);
  const choices = roles.filter(({ reach }) => reach !== "classes" || classes.length > 0);

  return (
    <>
      <Button
        className="self-start"
        icon={<PlusIcon aria-hidden="true" />}
        onClick={() => setIsAdding(true)}
        variant="outline"
      >
        {t("Invite someone who works here")}
      </Button>
      {isAdding && (
        <GiveRoleSheet
          classes={classes}
          invites
          onClose={() => setIsAdding(false)}
          roles={choices.map(({ name, reach, role }) => ({
            name: name ?? nameRole(role),
            reach,
            role,
          }))}
          schoolId={schoolId}
          title={t("Invite someone who works here")}
        />
      )}
    </>
  );
}
