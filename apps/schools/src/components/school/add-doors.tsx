"use client";

import { useRoleName } from "@/components/people/role-name";
import { UndoImport } from "@/components/people/undo-import";
import { InviteStaffSheet } from "@/components/roles/give-role";
import { getSetupPath } from "@/lib/setup-paths";
import { type TeachingChoice } from "@zoonk/core/schools/classes/teaching-choices";
import { type LastImport } from "@zoonk/core/schools/imports/see-import";
import { type SchoolRoleShape } from "@zoonk/core/schools/roles/role-list";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { Button } from "@zoonk/ui/components/button";
import { UserRoundIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { Door, Doors } from "../look/doors";
import { FindChild } from "./find-child";

type Known = { id: string; name: string } | undefined;

type Asked = "adult" | "staff" | "undo" | null;

function Someone({ person }: { person: Known }) {
  return person ? (
    <PersonFace isNamed person={person} size="88cqw" />
  ) : (
    <span className="bg-background text-muted-foreground grid size-[88cqw] place-items-center rounded-full">
      <UserRoundIcon aria-hidden="true" className="size-1/2" />
    </span>
  );
}

/** Whom somebody adds to a school, as four pictures. Each asks the rest one thing at a time. */
export function AddDoors({
  adds,
  choices,
  known,
  last,
  roles,
  schoolId,
  startsWith,
}: {
  adds: { adult: boolean; staff: boolean; student: boolean };
  /** Somebody of each kind who's here already, so each picture is a face this school knows. */
  known: { adult: Known; staff: Known; student: Known };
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
            art={<Someone person={known.student} />}
            open={{ href: "/people/add/student" }}
            title={t({ description: "Whom somebody adds to a school.", message: "A student" })}
          />
        )}
        {adds.adult && (
          <Door
            art={<Someone person={known.adult} />}
            open={{ onClick: () => setAsked("adult") }}
            title={t({
              description: "Whom somebody adds to a school.",
              message: "An adult of a family",
            })}
          />
        )}
        {adds.staff && (
          <Door
            art={<Someone person={known.staff} />}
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
            title={t("A list")}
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
