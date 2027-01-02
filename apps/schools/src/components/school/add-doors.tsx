"use client";

import { useRoleName } from "@/components/people/role-name";
import { UndoImport } from "@/components/people/undo-import";
import { InviteStaffSheet } from "@/components/roles/give-role";
import { getSetupPath } from "@/lib/setup-paths";
import { type TeachingChoice } from "@zoonk/core/schools/classes/teaching-choices";
import { type LastImport } from "@zoonk/core/schools/imports/see-import";
import { type SchoolRoleShape } from "@zoonk/core/schools/roles/role-list";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { Door, Doors } from "../look/doors";
import { FindChild } from "./find-child";

type Asked = "adult" | "staff" | "undo" | null;

/** Whom somebody adds to a school, as four pictures. Each asks the rest one thing at a time. */
export function AddDoors({
  adds,
  choices,
  last,
  roles,
  schoolId,
  startsWith,
}: {
  adds: { adult: boolean; staff: boolean; student: boolean };
  choices: readonly TeachingChoice[];
  /** The last list, for as long as it can be taken back. */
  last: LastImport | null;
  roles: readonly Pick<SchoolRoleShape, "name" | "reach" | "role">[];
  schoolId: string;
  startsWith: Asked;
}) {
  const t = useExtracted();
  const nameRole = useRoleName();
  const [asked, setAsked] = useState<Asked>(startsWith);
  const close = () => setAsked(null);

  return (
    <>
      <Doors>
        {adds.student && (
          <Door
            kind="giveWork"
            open={{ href: "/people/add/student" }}
            title={t({ description: "Whom somebody adds to a school.", message: "A student" })}
          />
        )}
        {adds.adult && (
          <Door
            kind="home"
            open={{ onClick: () => setAsked("adult") }}
            title={t({
              description: "Whom somebody adds to a school.",
              message: "A parent or guardian",
            })}
          />
        )}
        {adds.staff && (
          <Door
            kind="loginCard"
            open={{ onClick: () => setAsked("staff") }}
            title={t({
              description: "Whom somebody adds to a school.",
              message: "Somebody who works here",
            })}
          />
        )}
        {adds.student && (
          <Door
            kind="worksheet"
            open={{ href: getSetupPath(schoolId, "people") }}
            title={t({
              description: "Adds many people to a school at once, from a file or a list.",
              message: "Many at once",
            })}
          />
        )}
      </Doors>
      {last && (
        <Button
          className="text-muted-foreground self-start"
          edge="start"
          onClick={() => setAsked("undo")}
          size="sm"
          variant="ghost"
        >
          {t("Take the last list back")}
        </Button>
      )}
      {last && (
        <UndoImport last={last} onClose={close} open={asked === "undo"} schoolId={schoolId} />
      )}
      {asked === "adult" && <FindChild onClose={close} schoolId={schoolId} />}
      {asked === "staff" && (
        <InviteStaffSheet
          choices={choices}
          onClose={close}
          roles={roles
            .filter(({ reach }) => reach !== "classes" || choices.length > 0)
            .map(({ name, reach, role }) => ({ name: name ?? nameRole(role), reach, role }))}
          schoolId={schoolId}
        />
      )}
    </>
  );
}
