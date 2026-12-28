"use client";

import { useRoleName } from "@/components/people/role-name";
import { InviteStaffSheet } from "@/components/roles/give-role";
import { type TeachingChoice } from "@zoonk/core/schools/classes/teaching-choices";
import { type SchoolRoleShape } from "@zoonk/core/schools/roles/role-list";
import { Button } from "@zoonk/ui/components/button";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";

/** Somebody who works here and isn't in the records yet. Without an email they join the list, and get a code on paper. */
export function InviteSomeone({
  choices,
  roles,
  schoolId,
  startsOpen = false,
}: {
  choices: readonly TeachingChoice[];
  roles: readonly Pick<SchoolRoleShape, "name" | "reach" | "role">[];
  schoolId: string;
  /** Whoever came to invite somebody types their name at once. */
  startsOpen?: boolean;
}) {
  const t = useExtracted();
  const nameRole = useRoleName();
  const [isOpen, setIsOpen] = useState(startsOpen);
  const known = roles.filter(({ reach }) => reach !== "classes" || choices.length > 0);

  return (
    <>
      <Button
        icon={<PlusIcon aria-hidden="true" />}
        onClick={() => setIsOpen(true)}
        size="lg"
        type="button"
        variant="outline"
      >
        {t({ description: "Opens the page that lets staff and families in.", message: "Invite" })}
      </Button>
      {isOpen && (
        <InviteStaffSheet
          choices={choices}
          onClose={() => setIsOpen(false)}
          roles={known.map(({ name, reach, role }) => ({
            name: name ?? nameRole(role),
            reach,
            role,
          }))}
          schoolId={schoolId}
        />
      )}
    </>
  );
}
