"use client";

import { dropRoleAction, saveRoleAction } from "@/lib/access-actions";
import { useChange } from "@/lib/use-change";
import { type RoleAccess } from "@zoonk/core/schools/access/roles";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type ClassChoice } from "./give-role";
import { RoleAreas } from "./role-areas";
import { RolePeople } from "./role-people";
import { type SeenRole } from "./role-table";
import { useRoleProblems } from "./use-role-problems";

function isSame(first: RoleAccess, second: RoleAccess): boolean {
  const areas = new Set([...Object.keys(first), ...Object.keys(second)]);
  return [...areas].every((area) => Reflect.get(first, area) === Reflect.get(second, area));
}

/** One role: who has it, and everything it sees and changes. */
export function RoleScreen({
  canChange,
  classes,
  marks,
  own,
  role,
  schoolId,
  title,
}: {
  canChange: boolean;
  classes: readonly ClassChoice[];
  marks: string;
  own: RoleAccess;
  role: SeenRole;
  schoolId: string;
  title: string;
}) {
  const t = useExtracted();
  const router = useRouter();
  const why = useRoleProblems();
  const { change, pending } = useChange();
  const [access, setAccess] = useState(role.access);
  const { isChanged, isOurs, name, people, reach } = role;

  const save = () =>
    change(
      () =>
        saveRoleAction({
          access,
          own: name === null ? null : { name, reach },
          role: role.role,
          schoolId,
        }),
      {
        onDone: () => {
          showSuccessToast(
            t({
              description: "[item-status] What someone just changed was saved.",
              message: "Saved",
            }),
          );

          router.refresh();
        },
        why,
      },
    );

  const drop = () =>
    change(() => dropRoleAction({ role: role.role, schoolId }), {
      onDone: () => {
        router.push("/settings/roles");
        router.refresh();
      },
      why,
    });

  const canDrop = canChange && (isOurs ? isChanged : people.length === 0);

  return (
    <>
      <RolePeople
        canChange={canChange}
        canGive={role.role !== "townOffice"}
        classes={classes}
        role={role}
        schoolId={schoolId}
        title={title}
      />
      <RoleAreas
        access={access}
        marks={marks}
        onChange={setAccess}
        own={canChange ? own : {}}
        saved={role.access}
      />
      {canChange && (
        <BottomBar>
          <BottomBarActions
            secondary={
              canDrop && (
                <Button disabled={pending} onClick={drop} size="lg" type="button" variant="outline">
                  {isOurs ? t("Put it back as it came") : t("Delete this role")}
                </Button>
              )
            }
          >
            <Button
              busy={pending}
              disabled={isSame(access, role.access)}
              onClick={save}
              size="lg"
              type="button"
            >
              {t("Save")}
            </Button>
          </BottomBarActions>
        </BottomBar>
      )}
    </>
  );
}
