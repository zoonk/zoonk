"use client";

import { changeCustodyAction, openCustodyAction, removeGuardianAction } from "@/lib/people-actions";
import { useChange } from "@/lib/use-change";
import { type seeCustody } from "@zoonk/core/schools/people/family";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { SwitchSettingRow } from "@zoonk/learn/_components/setting-rows";
import { TaskHeaderMenu } from "@zoonk/learn/_components/task-header-menu";
import { Button } from "@zoonk/ui/components/button";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { safeAsync } from "@zoonk/utils/error";
import { LockIcon, UserMinusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useOptimistic, useState, useTransition } from "react";
import { type z } from "zod";
import { useRelationName } from "../people/role-name";
import { usePersonReasons } from "../people/use-person-reasons";
import { useSecondStep } from "../second-step/second-step-provider";

type Custody = z.output<typeof seeCustody.output>[number];

/**
 * Each switch saves by itself, since a judge's order can't wait for someone to find a Save button. One that
 * isn't saved goes back, so it never shows a right nobody gave or took away.
 */
function CustodyCard({
  adult,
  onChanged,
  personId,
}: {
  adult: Custody;
  onChanged: (adult: Custody | null) => void;
  personId: string;
}) {
  const t = useExtracted();
  const toRelation = useRelationName();
  const { change, pending } = useChange(usePersonReasons());
  const [shown, show] = useOptimistic(adult);
  const { id: adultId, name } = adult;

  const set = (changes: Partial<Custody>) => {
    const next = { ...adult, ...changes };

    change(
      () =>
        changeCustodyAction({
          adultId,
          getsMessages: next.getsMessages,
          mayPickUp: next.mayPickUp,
          maySee: next.maySee,
          personId,
          relation: next.relation,
        }),
      { onDone: () => onChanged(next), show: () => show(next) },
    );
  };

  const takeOff = () =>
    change(() => removeGuardianAction({ adultId, personId }), { onDone: () => onChanged(null) });

  return (
    <section className="bg-muted/60 flex flex-col gap-2 rounded-xl p-4 lg:p-5">
      <div className="flex items-center gap-3">
        <PersonFace isNamed person={{ id: adultId, name }} />
        <span className="flex min-w-0 flex-1 flex-col">
          <h2 className="font-medium wrap-anywhere">{name}</h2>
          <span className="text-muted-foreground text-sm">{toRelation(adult.relation)}</span>
        </span>
        <TaskHeaderMenu
          label={t({
            description: "Said by a screen reader: a menu about one adult of a student's family.",
            message: "Options for {name}",
            values: { name },
          })}
        >
          <DropdownMenuItem disabled={pending} onClick={takeOff}>
            <UserMinusIcon aria-hidden="true" />
            {t({
              description:
                "[company-content] Takes an adult off a child's family. The adult stays in the school's records.",
              message: "Take off this family",
            })}
          </DropdownMenuItem>
        </TaskHeaderMenu>
      </div>
      <ListGroup>
        <SwitchSettingRow
          checked={shown.maySee}
          disabled={pending}
          label={t("Can see the child’s school life")}
          onCheckedChange={(maySee) => set({ maySee, ...(!maySee && { getsMessages: false }) })}
        />
        <SwitchSettingRow
          checked={shown.getsMessages}
          disabled={pending || !shown.maySee}
          label={t("Gets messages")}
          onCheckedChange={(getsMessages) => set({ getsMessages })}
        />
        <SwitchSettingRow
          checked={shown.mayPickUp}
          disabled={pending}
          label={t("Can pick up")}
          onCheckedChange={(mayPickUp) => set({ mayPickUp })}
        />
      </ListGroup>
    </section>
  );
}

/**
 * What each adult of a student may do. It's asked for once the page is open, because it's private: few may read it,
 * after a second step, and each reading is written down.
 */
export function FamilyCan({ personId }: { personId: string }) {
  const t = useExtracted();
  const onFailed = useChangeSaveFailed();
  const withSecondStep = useSecondStep();
  const [custody, setCustody] = useState<readonly Custody[] | null>(null);
  const [isOpening, startOpening] = useTransition();

  function open() {
    startOpening(async () => {
      const { data } = await safeAsync(() => withSecondStep(() => openCustodyAction(personId)));

      if (data?.status === "ready") {
        setCustody(data.data);
      } else if (data?.status !== "secondStepNeeded") {
        onFailed();
      }
    });
  }

  const openFirst = useEffectEvent(open);

  // The row was the press: whoever came here asked for it, and the second step still stands before it.
  useEffect(() => {
    openFirst();
  }, []);

  if (!custody) {
    return (
      <Button
        busy={isOpening}
        className="self-start"
        icon={<LockIcon aria-hidden="true" />}
        onClick={open}
        variant="outline"
      >
        {t({
          description: "[button] Asks for a code, and then shows what is private.",
          message: "Unlock",
        })}
      </Button>
    );
  }

  const change = (adultId: string, next: Custody | null) =>
    setCustody(custody.flatMap((one) => (one.id === adultId ? (next ?? []) : one)));

  return (
    <div className="grid gap-4">
      {custody.map((adult) => (
        <CustodyCard
          adult={adult}
          key={adult.id}
          onChanged={(next) => change(adult.id, next)}
          personId={personId}
        />
      ))}
    </div>
  );
}
